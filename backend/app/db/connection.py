"""Database connection and session management."""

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

try:
    import pypyodbc
    HAS_PYODBC = True
except ImportError:
    HAS_PYODBC = False
    try:
        import pyodbc as pypyodbc
    except ImportError:
        import pymssql
        pypyodbc = None


class DatabaseConnection:
    """SQL Server database connection manager."""

    def __init__(self):
        self.host = settings.db_host
        self.port = settings.db_port
        self.user = settings.db_user
        self.password = settings.db_password
        self.database = settings.db_name
        self._connection: Optional[object] = None
        self.use_pypyodbc = HAS_PYODBC

    def connect(self):
        """Create and return a database connection."""
        if self._connection is None:
            try:
                if self.use_pypyodbc and pypyodbc:
                    # Using pypyodbc (pure Python, no Rust compilation)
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
                    self._connection = pypyodbc.connect(connection_string, autocommit=True)
                else:
                    # Fallback to pymssql
                    import pymssql
                    self._connection = pymssql.connect(
                        server=self.host,
                        user=self.user,
                        password=self.password,
                        database=self.database,
                        port=self.port,
                        timeout=30,
                    )
                logger.info(f"Connected to database: {self.database}")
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

    # SQLSTATEs that mean the connection itself is broken (Azure SQL drops idle connections,
    # serverless auto-pause, network blips). On these we reconnect and retry.
    _CONNECTION_ERROR_STATES = ("08S01", "08001", "08003", "08007", "HYT00", "HYT01", "40001", "40613", "40197", "40501")
    # Serverless auto-resume takes 30–60 s. Waits between attempts (seconds); total ≈ 60 s.
    _RETRY_WAITS = (0, 3, 6, 10, 15, 20)

    def _is_connection_error(self, exc: Exception) -> bool:
        text = str(exc)
        if any(state in text for state in self._CONNECTION_ERROR_STATES):
            return True
        return any(
            marker in text
            for marker in (
                "Communication link failure",
                "TCP Provider",
                "not currently available",   # 40613 – database is resuming
                "Login timeout",
                "Cannot open server",
            )
        )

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

    def execute_query(self, query: str, params: tuple = None) -> list:
        """Execute a SELECT query and return results."""

        def run(conn):
            cursor = conn.cursor()
            if params:
                cursor.execute(query, params)
            else:
                cursor.execute(query)

            # Fetch all results as dictionaries
            columns = [desc[0] for desc in cursor.description] if cursor.description else []
            results = [dict(zip(columns, row)) for row in cursor.fetchall()]
            cursor.close()
            return results

        return self._with_reconnect(run, "Query execution")

    def execute_update(self, query: str, params: tuple = None) -> int:
        """Execute an INSERT/UPDATE/DELETE query and return affected rows."""

        def run(conn):
            cursor = conn.cursor()
            try:
                if params:
                    cursor.execute(query, params)
                else:
                    cursor.execute(query)

                # With autocommit enabled (pypyodbc) an explicit commit would raise "invalid transaction state"
                if not getattr(conn, "autocommit", False):
                    conn.commit()

                affected_rows = cursor.rowcount
                cursor.close()
                return affected_rows
            except Exception:
                if not getattr(conn, "autocommit", False):
                    try:
                        conn.rollback()
                    except Exception:
                        pass
                raise

        return self._with_reconnect(run, "Update execution")

    def execute_many(self, query: str, params_list: list) -> int:
        """Execute multiple queries with different parameters."""
        try:
            conn = self.connect()
            cursor = conn.cursor()

            for params in params_list:
                cursor.execute(query, params)

            conn.commit()

            affected_rows = cursor.rowcount
            cursor.close()
            return affected_rows
        except Exception as e:
            conn.rollback()
            logger.error(f"Batch execution failed: {e}")
            raise


# Global database instance
db = DatabaseConnection()


def get_db() -> DatabaseConnection:
    """Dependency to inject database connection in FastAPI endpoints."""
    return db
