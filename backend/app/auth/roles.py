"""Role-based access control (RBAC) definitions and decorators."""

from enum import Enum
from typing import List, Optional
from fastapi import HTTPException, Depends, status
from functools import wraps


class Role(str, Enum):
    """Available user roles."""
    ADMIN = "admin"
    FEDERATION = "federation"
    CLUB = "club"
    ATHLETE = "athlete"
    GUEST = "guest"


class RBACMatrix:
    """
    Role-Based Access Control Matrix.
    Defines which roles can access which features.

    Format: feature_name -> list of allowed roles
    """

    WETTKAMPFRESULTATE = {
        Role.ADMIN: ["read", "write"],
        Role.FEDERATION: ["read", "write"],
        Role.CLUB: ["read"],  # Own club only
        Role.ATHLETE: ["read"],  # Own only
        Role.GUEST: [],
    }

    PISTE_RESULTS = {
        Role.ADMIN: ["read", "write"],
        Role.FEDERATION: ["read", "write"],
        Role.CLUB: ["read"],
        Role.ATHLETE: ["read"],  # Own only
        Role.GUEST: [],
    }

    ATHLETES = {
        Role.ADMIN: ["read", "write"],
        Role.FEDERATION: ["read", "write"],
        Role.CLUB: ["read", "write"],  # Own club only
        Role.ATHLETE: ["read", "write"],  # Own profile only
        Role.GUEST: [],
    }

    COMPETITIONS = {
        Role.ADMIN: ["read", "write"],
        Role.FEDERATION: ["read", "write"],
        Role.CLUB: ["read"],
        Role.ATHLETE: ["read"],
        Role.GUEST: ["read"],  # Public competitions only
    }

    JUDGES = {
        Role.ADMIN: ["read", "write"],
        Role.FEDERATION: ["read", "write"],
        Role.CLUB: ["read"],  # Own club only
        Role.ATHLETE: [],
        Role.GUEST: [],
    }

    ADMIN_PANEL = {
        Role.ADMIN: ["read", "write"],
        Role.FEDERATION: [],
        Role.CLUB: [],
        Role.ATHLETE: [],
        Role.GUEST: [],
    }

    @classmethod
    def can_access(cls, feature: str, role: Role, action: str = "read") -> bool:
        """
        Check if a role can perform an action on a feature.

        Args:
            feature: Feature name (e.g., "ATHLETES")
            role: User role
            action: "read" or "write"

        Returns:
            True if role can perform action on feature
        """
        matrix = getattr(cls, feature, {})
        permissions = matrix.get(role, [])
        return action in permissions


def require_role(*allowed_roles: Role):
    """
    Decorator to require specific roles for an endpoint.

    Usage:
        @app.get("/admin/settings")
        @require_role(Role.ADMIN)
        def admin_settings(current_user = Depends(...)):
            ...

    Or multiple roles:
        @require_role(Role.ADMIN, Role.FEDERATION)
        def view_all_results(...):
            ...
    """
    def decorator(func):
        @wraps(func)
        async def wrapper(*args, **kwargs):
            # Note: current_user will be injected by FastAPI dependency
            current_user = kwargs.get("current_user")

            if not current_user:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Not authenticated"
                )

            user_role = Role(current_user.get("role", "guest"))

            if user_role not in allowed_roles:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=f"Insufficient permissions. Required roles: {[r.value for r in allowed_roles]}"
                )

            return await func(*args, **kwargs) if hasattr(func, '__await__') else func(*args, **kwargs)

        return wrapper

    if len(allowed_roles) == 1 and callable(allowed_roles[0]):
        # Called without arguments: @require_role
        func = allowed_roles[0]
        return decorator(func)

    return decorator


def has_access(feature: str, role: Role, action: str = "read") -> bool:
    """
    Check if a role has access to a feature.

    Usage in endpoints:
        if has_access("ATHLETES", current_user["role"], "write"):
            # Can write to athletes
            ...
    """
    return RBACMatrix.can_access(feature, role, action)
