"""Database connection and session management."""

import logging
from typing import Optional
from app.config import settings

logger = logging.getLogger(__name__)

try:
    import pyodbc
    HAS_PYODBC = True
except ImportError:
    HAS_PYODBC = False
    import pymssql


class DatabaseConnection:
    """SQL Server database connection manager."""

    def __init__(self):
        self.host = settings.db_host
        self.port = settings.db_port
        self.user = settings.db_user
        self.password = settings.db_password
        self.database = settings.db_name
        self._connection: Optional[object] = None
        self.use_pyodbc = HAS_PYODBC

    def connect(self):
        """Create and return a database connection."""
        if self._connection is None:
            try:
                if self.use_pyodbc:
                    # Using pyodbc (better for Azure SQL)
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
                    self._connection = pyodbc.connect(connection_string)
                    self._connection.autocommit = True
                else:
                    # Fallback to pymssql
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
            self._connection.close()
            self._connection = None
            logger.info("Disconnected from database")

    def execute_query(self, query: str, params: tuple = None) -> list:
        """Execute a SELECT query and return results."""
        try:
            conn = self.connect()
            cursor = conn.cursor()

            if params:
                cursor.execute(query, params)
            else:
                cursor.execute(query)

            # Fetch all results as dictionaries
            columns = [desc[0] for desc in cursor.description] if cursor.description else []
            results = []
            for row in cursor.fetchall():
                results.append(dict(zip(columns, row)))

            cursor.close()
            return results
        except Exception as e:
            logger.error(f"Query execution failed: {e}")
            raise

    def execute_update(self, query: str, params: tuple = None) -> int:
        """Execute an INSERT/UPDATE/DELETE query and return affected rows."""
        try:
            conn = self.connect()
            cursor = conn.cursor()

            if params:
                cursor.execute(query, params)
            else:
                cursor.execute(query)

            if self.use_pyodbc:
                conn.commit()
            else:
                conn.commit()

            affected_rows = cursor.rowcount
            cursor.close()
            return affected_rows
        except Exception as e:
            if self.use_pyodbc:
                conn.rollback()
            logger.error(f"Update execution failed: {e}")
            raise

    def execute_many(self, query: str, params_list: list) -> int:
        """Execute multiple queries with different parameters."""
        try:
            conn = self.connect()
            cursor = conn.cursor()

            for params in params_list:
                cursor.execute(query, params)

            if self.use_pyodbc:
                conn.commit()
            else:
                conn.commit()

            affected_rows = cursor.rowcount
            cursor.close()
            return affected_rows
        except Exception as e:
            if self.use_pyodbc:
                conn.rollback()
            logger.error(f"Batch execution failed: {e}")
            raise


# Global database instance
db = DatabaseConnection()


def get_db() -> DatabaseConnection:
    """Dependency to inject database connection in FastAPI endpoints."""
    return db

