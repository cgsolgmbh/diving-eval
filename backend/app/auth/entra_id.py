"""Azure Entra ID (OAuth 2.0) authentication integration."""

from fastapi import HTTPException, status, Depends
from fastapi.security import HTTPBearer, HTTPAuthCredentials
from jose import JWTError, jwt
from typing import Optional, Dict, Any
from datetime import datetime, timedelta
from app.config import settings


security = HTTPBearer()


class EntraIDAuth:
    """Azure Entra ID authentication handler."""

    def __init__(self):
        self.client_id = settings.entra_client_id
        self.client_secret = settings.entra_client_secret
        self.tenant_id = settings.entra_tenant_id
        self.secret_key = settings.secret_key

    def create_token(self, data: dict, expires_delta: Optional[timedelta] = None) -> str:
        """Create a JWT token for local use."""
        to_encode = data.copy()

        if expires_delta:
            expire = datetime.utcnow() + expires_delta
        else:
            expire = datetime.utcnow() + timedelta(hours=24)

        to_encode.update({"exp": expire})
        encoded_jwt = jwt.encode(to_encode, self.secret_key, algorithm="HS256")
        return encoded_jwt

    def verify_token(self, token: str) -> Dict[str, Any]:
        """Verify and decode JWT token."""
        try:
            payload = jwt.decode(token, self.secret_key, algorithms=["HS256"])
            return payload
        except JWTError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication credentials",
                headers={"WWW-Authenticate": "Bearer"},
            )

    async def get_current_user(self, credentials: HTTPAuthCredentials = Depends(security)) -> Dict[str, Any]:
        """
        Dependency to extract and verify current user from JWT token.

        In production, this would validate against Entra ID.
        For now, it validates local JWT tokens.
        """
        token = credentials.credentials

        try:
            payload = self.verify_token(token)
            user_id: str = payload.get("sub")
            role: str = payload.get("role", "guest")
            email: str = payload.get("email")

            if not user_id:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Token missing user ID"
                )

            return {
                "user_id": user_id,
                "email": email,
                "role": role,
                "is_guest": role == "guest",
            }
        except JWTError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication credentials",
                headers={"WWW-Authenticate": "Bearer"},
            )

    async def login(self, email: str, password: Optional[str] = None) -> Dict[str, Any]:
        """
        Handle user login.

        In production:
        - Validate against Entra ID
        - Check if user is guest (via email)
        - Assign roles based on group membership

        For now: Simplified mock implementation
        """
        # TODO: Call Entra ID API to validate credentials
        # For development, we'll use mock data

        # Simulate role assignment
        role = self._get_user_role(email)

        token_data = {
            "sub": email.split("@")[0],  # username
            "email": email,
            "role": role,
        }

        token = self.create_token(token_data)

        return {
            "access_token": token,
            "token_type": "bearer",
            "user": {
                "email": email,
                "role": role,
            }
        }

    def _get_user_role(self, email: str) -> str:
        """
        Determine user role based on email domain and Entra ID group membership.

        Rules:
        - Admin: special list (env var or DB)
        - Federation: special list
        - Club: has club_id in profile
        - Athlete: standard user
        - Guest: external email (non-organization)
        """
        # TODO: Query Entra ID groups and profile

        # Mock implementation
        if "admin" in email:
            return "admin"
        elif "federation" in email:
            return "federation"
        elif email.endswith("@swimmingclub.ch"):
            return "club"
        else:
            return "athlete"


# Global auth instance
auth = EntraIDAuth()


# Dependency to use in endpoints
async def get_current_user(credentials: HTTPAuthCredentials = Depends(security)) -> Dict[str, Any]:
    """Get current authenticated user."""
    return await auth.get_current_user(credentials)


async def get_current_admin(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    """Dependency that requires admin role."""
    if current_user.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )
    return current_user


async def get_current_federation(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    """Dependency that requires federation or admin role."""
    role = current_user.get("role")
    if role not in ["admin", "federation"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Federation access required"
        )
    return current_user
