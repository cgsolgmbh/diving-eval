"""Database connection and session management.

Two drivers are supported (selected with the DB_DRIVER setting):
  * "odbc"    – pypyodbc/pyodbc with "ODBC Driver 18 for SQL Server" (local development on Windows)
  * "pymssql" – pure wheel incl. FreeTDS, no system ODBC driver needed (Azure App Service Linux, like v2)
  * "auto"    – odbc if an ODBC driver library is importable, otherwise pymssql

All code uses "?" placeholders and lower-case column names; this layer normalises both for every driver.
"""

import logging
import time
from typing import Optional
from fastapi import HTTPException, status
from app.config import settings

logger = logging.getLogger(__name__)


class DatabaseUnavailable(HTTPException):
    """Raised when the (serverless) database could not be reached after several attempts.
    Subclass of HTTPException so routes pass it through unchanged as HTTP 503."""

    def __init__(self, detail: str):
        super().__init__(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=detail, headers={"Retry-After": "15"})


def _resolve_driver() -> str:
    wanted = (getattr(settings, "db_driver", "auto") or "auto").strip().lower()
    if wanted in ("odbc", "pymssql"):
        return wanted
    try:
        import pypyodbc  # noqa: F401
        return "odbc"
    except ImportError:
        pass
    try:
        import pyodbc  # noqa: F401
        return "odbc"
    except ImportError:
        return "pymssql"


class DatabaseConnection:
    """SQL Server database connection manager."""

    def __init__(self):
        self.host = settings.db_host
        self.port = settings.db_port
        self.user = settings.db_user
        self.password = settings.db_password
        self.database = settings.db_name
        self._connection: Optional[object] = None
        self.driver = _resolve_driver()
        logger.info(f"Database driver: {self.driver}")

    def connect(self):
        """Create and return a database connection."""
        if self._connection is None:
            try:
                if self.driver == "odbc":
                    try:
                        import pypyodbc as odbc
                    except ImportError:
                        import pyodbc as odbc
                    connection_string = (
                        f"Driver={{ODBC Driver 18 for SQL Server}};"
                        f"Server=tcp:{self.host},{self.port};"
                        f"Database={self.database};"
                        f"UID={self.user};"
                        f"PWD={self.password};"
                        f"Encrypt=yes;"
                        f"TrustServerCertificate=no;"
                        f"Connection Timeout=30;"
                    )
                    self._connection = odbc.connect(connection_string, autocommit=True)
                else:
                    import pymssql
                    self._connection = pymssql.connect(
                        server=self.host,
                        user=self.user,
                        password=self.password,
                        database=self.database,
                        port=str(self.port),
                        login_timeout=30,
                        timeout=120,
                        autocommit=True,
                        tds_version="7.4",
                        charset="UTF-8",
                    )
                logger.info(f"Connected to database: {self.database} ({self.driver})")
            except Exception as e:
                logger.error(f"Database connection failed: {e}")
                raise

        return self._connection

    def disconnect(self):
        """Close database connection."""
        if self._connection is not None:
            try:
                self._connection.close()
            except Exception:
                pass  # connection may already be dead
            self._connection = None
            logger.info("Disconnected from database")

    # Markers that mean the connection itself is broken (Azure SQL drops idle connections,
    # serverless auto-pause, network blips). On these we reconnect and retry.
    _CONNECTION_ERROR_STATES = ("08S01", "08001", "08003", "08007", "HYT00", "HYT01", "40001", "40613", "40197", "40501")
    _CONNECTION_ERROR_MARKERS = (
        "Communication link failure",
        "TCP Provider",
        "not currently available",   # 40613 – database is resuming
        "Login timeout",
        "Cannot open server",
        # pymssql / FreeTDS
        "Adaptive Server connection failed",
        "Adaptive Server is unavailable",
        "DB-Lib error message 20009",
        "DB-Lib error message 20003",
        "DB-Lib error message 20004",
        "DB-Lib error message 20006",
        "DB-Lib error message 20047",
        "Write to the server failed",
        "Read from the server failed",
        "Unable to connect",
        "connection is closed",
        "Not connected",
    )
    # Serverless auto-resume takes 30–60 s. Waits between attempts (seconds); total ≈ 60 s.
    _RETRY_WAITS = (0, 3, 6, 10, 15, 20)

    def _is_connection_error(self, exc: Exception) -> bool:
        text = str(exc)
        if any(state in text for state in self._CONNECTION_ERROR_STATES):
            return True
        return any(marker in text for marker in self._CONNECTION_ERROR_MARKERS)

    def _with_reconnect(self, operation, description: str):
        """Run `operation(conn)`; on a dead/resuming connection reconnect and retry with backoff."""
        last_error: Optional[Exception] = None
        for attempt, wait in enumerate(self._RETRY_WAITS, start=1):
            if wait:
                time.sleep(wait)
            try:
                conn = self.connect()
                return operation(conn)
            except Exception as e:
                if not self._is_connection_error(e):
                    logger.error(f"{description} failed: {e}")
                    raise
                last_error = e
                self.disconnect()
                if attempt < len(self._RETRY_WAITS):
                    logger.warning(
                        f"{description}: database not reachable (attempt {attempt}/{len(self._RETRY_WAITS)}, "
                        f"{str(e)[:100]}) – probably waking up, retrying in {self._RETRY_WAITS[attempt]}s..."
                    )
        logger.error(f"{description} failed after {len(self._RETRY_WAITS)} attempts: {last_error}")
        raise DatabaseUnavailable(
            "Die Datenbank ist gerade am Aufwachen (serverlose Azure SQL). Bitte in ein paar Sekunden nochmals versuchen."
        ) from last_error

    def _prepare(self, query: str, params):
        """pymssql uses %s placeholders; ODBC uses ?. (pymssql only substitutes %s / %(name)s, so literal %
        – e.g. in [JEM%] or LIKE 'x%' – must NOT be escaped.)"""
        if self.driver == "pymssql" and params:
            return query.replace("?", "%s"), tuple(params)
        return query, params

    def _execute(self, cursor, query: str, params):
        q, p = self._prepare(query, params)
        if p:
            cursor.execute(q, p)
        else:
            cursor.execute(q)

    def execute_query(self, query: str, params: tuple = None) -> list:
        """Execute a SELECT query and return results as dicts with lower-case column names."""

        def run(conn):
            cursor = conn.cursor()
            self._execute(cursor, query, params)
            columns = [str(desc[0]).lower() for desc in cursor.description] if cursor.description else []
            results = [dict(zip(columns, row)) for row in cursor.fetchall()]
            cursor.close()
            return results

        return self._with_reconnect(run, "Query execution")

    def execute_update(self, query: str, params: tuple = None) -> int:
        """Execute an INSERT/UPDATE/DELETE query and return affected rows (autocommit)."""

        def run(conn):
            cursor = conn.cursor()
            self._execute(cursor, query, params)
            affected_rows = cursor.rowcount
            cursor.close()
            return affected_rows

        return self._with_reconnect(run, "Update execution")

    def execute_many(self, query: str, params_list: list) -> int:
        """Execute the same statement for several parameter sets."""
        total = 0
        for params in params_list:
            total += max(self.execute_update(query, params), 0)
        return total


# Global database instance
db = DatabaseConnection()


def get_db() -> DatabaseConnection:
    """Dependency to inject database connection in FastAPI endpoints."""
    return db
