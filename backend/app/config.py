"""Application configuration - loads from environment variables."""

from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    """Application settings loaded from .env file or environment variables."""

    # Database
    db_host: str
    db_port: int = 1433
    db_user: str
    db_password: str
    db_name: str
    db_driver: str = "auto"          # auto | odbc | pymssql (Azure App Service Linux: pymssql)

    # Authentication
    # "dev"      – mock login (any e-mail, role from the e-mail), for local development only
    # "easyauth" – Azure App Service authentication (Entra ID); user + groups from X-MS-CLIENT-PRINCIPAL
    auth_mode: str = "dev"
    admin_group_ids: str = ""        # comma-separated Entra group object IDs -> role "admin"
    federation_group_ids: str = ""   # -> role "federation"
    club_group_ids: str = ""         # -> role "club"
    admin_emails: str = ""           # optional comma-separated e-mails that are always admin

    # Azure Entra ID (only used for documentation / future token validation)
    entra_client_id: str = ""
    entra_client_secret: str = ""
    entra_tenant_id: str = ""

    # App
    app_env: str = "development"
    app_debug: bool = False
    secret_key: str

    # CORS (comma-separated string in .env)
    cors_origins: str = "http://localhost:5173,http://localhost:3000"

    # Logging
    log_level: str = "INFO"

    class Config:
        env_file = ".env"
        case_sensitive = False

    @property
    def db_connection_string(self) -> str:
        """Build SQL Server connection string."""
        return (
            f"DRIVER={{ODBC Driver 17 for SQL Server}};"
            f"SERVER={self.db_host};"
            f"PORT={self.db_port};"
            f"UID={self.db_user};"
            f"PWD={self.db_password};"
            f"DATABASE={self.db_name};"
        )

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"


settings = Settings()

# Parse CORS origins string to list
if isinstance(settings.cors_origins, str):
    settings.cors_origins = [url.strip() for url in settings.cors_origins.split(",")]
