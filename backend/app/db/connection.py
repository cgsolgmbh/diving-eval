"""Database connection and session management."""

import pymssql
import logging
from typing import Optional
from app.config import settings

logger = logging.getLogger(__name__)


class DatabaseConnection:
    """SQL Server database connection manager."""

    def __init__(self):
        self.host = settings.db_host
        self.port = settings.db_port
        self.user = settings.db_user
        self.password = settings.db_password
        self.database = settings.db_name
        self._connection: Optional[pymssql.Connection] = None

    def connect(self) -> pymssql.Connection:
        """Create and return a database connection."""
        if self._connection is None:
            try:
                self._connection = pymssql.connect(
                    server=self.host,
                    user=self.user,
                    password=self.password,
                    database=self.database,
                    port=self.port,
                    timeout=30,
                )
                logger.info(f"Connected to database: {self.database}")
            except pymssql.Error as e:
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
            cursor = conn.cursor(as_dict=True)
            cursor.execute(query, params or ())
            results = cursor.fetchall()
            cursor.close()
            return results
        except pymssql.Error as e:
            logger.error(f"Query execution failed: {e}")
            raise

    def execute_update(self, query: str, params: tuple = None) -> int:
        """Execute an INSERT/UPDATE/DELETE query and return affected rows."""
        try:
            conn = self.connect()
            cursor = conn.cursor()
            cursor.execute(query, params or ())
            conn.commit()
            affected_rows = cursor.rowcount
            cursor.close()
            return affected_rows
        except pymssql.Error as e:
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
            conn.commit()
            affected_rows = cursor.rowcount
            cursor.close()
            return affected_rows
        except pymssql.Error as e:
            conn.rollback()
            logger.error(f"Batch execution failed: {e}")
            raise


# Global database instance
db = DatabaseConnection()


def get_db() -> DatabaseConnection:
    """Dependency to inject database connection in FastAPI endpoints."""
    return db
