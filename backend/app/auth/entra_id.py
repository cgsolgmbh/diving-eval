"""Authentication.

Two modes (settings.auth_mode):
  * "dev"      – local development: POST /api/auth/login issues a JWT for any e-mail, role derived from the e-mail.
  * "easyauth" – production on Azure App Service with Authentication (Entra ID) enabled. App Service validates the
                 Entra sign-in and injects the X-MS-CLIENT-PRINCIPAL header (base64 JSON with the token claims);
                 the role is derived from the user's Entra group membership:
                     admin_group_ids      -> "admin"
                     federation_group_ids -> "federation"
                     club_group_ids       -> "club"
                 Signed-in users without one of these groups get role "none" (no access).
"""

import base64
import json
import logging
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt

from app.config import settings

logger = logging.getLogger(__name__)
security = HTTPBearer(auto_error=False)

ROLE_PRIORITY = ("admin", "federation", "club")


def _csv(value: str) -> List[str]:
    return [v.strip().lower() for v in (value or "").split(",") if v.strip()]


def is_easyauth() -> bool:
    return (settings.auth_mode or "dev").strip().lower() == "easyauth"


class EntraIDAuth:
    def __init__(self):
        self.secret_key = settings.secret_key

    # ---------------- dev mode (mock JWT) ----------------
    def create_token(self, data: dict, expires_delta: Optional[timedelta] = None) -> str:
        to_encode = data.copy()
        to_encode.update({"exp": datetime.utcnow() + (expires_delta or timedelta(hours=24))})
        return jwt.encode(to_encode, self.secret_key, algorithm="HS256")

    def verify_token(self, token: str) -> Dict[str, Any]:
        try:
            return jwt.decode(token, self.secret_key, algorithms=["HS256"])
        except JWTError:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Invalid authentication credentials",
                                headers={"WWW-Authenticate": "Bearer"})

    async def login(self, email: str, password: Optional[str] = None) -> Dict[str, Any]:
        if is_easyauth():
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Password login is disabled – sign in with Microsoft (Entra ID).")
        role = self._dev_role(email)
        token = self.create_token({"sub": email.split("@")[0], "email": email, "role": role})
        return {"access_token": token, "token_type": "bearer", "user": {"email": email, "role": role}}

    @staticmethod
    def _dev_role(email: str) -> str:
        if "admin" in email:
            return "admin"
        if "federation" in email:
            return "federation"
        return "athlete"

    # ---------------- easyauth mode ----------------
    @staticmethod
    def parse_principal(header_value: str) -> Dict[str, Any]:
        data = json.loads(base64.b64decode(header_value + "=" * (-len(header_value) % 4)).decode("utf-8"))
        claims = data.get("claims") or []
        by_type: Dict[str, List[str]] = {}
        for c in claims:
            by_type.setdefault(c.get("typ"), []).append(c.get("val"))

        def first(*types: str) -> Optional[str]:
            for t in types:
                if by_type.get(t):
                    return by_type[t][0]
            return None

        email = first(
            "preferred_username",
            "email",
            "emails",
            "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress",
            "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/upn",
            "upn",
            "name",
        )
        name = first("name", "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name")
        groups = [g.lower() for g in by_type.get("groups", []) + by_type.get("http://schemas.microsoft.com/ws/2008/06/identity/claims/groups", [])]
        oid = first("http://schemas.microsoft.com/identity/claims/objectidentifier", "oid")
        return {"email": (email or "").lower(), "name": name, "groups": groups, "oid": oid}

    @staticmethod
    def role_for(email: str, groups: List[str]) -> str:
        gset = set(groups)
        if email and email.lower() in _csv(settings.admin_emails):
            return "admin"
        mapping = {
            "admin": _csv(settings.admin_group_ids),
            "federation": _csv(settings.federation_group_ids),
            "club": _csv(settings.club_group_ids),
        }
        for role in ROLE_PRIORITY:
            if gset & set(mapping[role]):
                return role
        return "none"

    def user_from_request(self, request: Request, credentials: Optional[HTTPAuthorizationCredentials]) -> Dict[str, Any]:
        if is_easyauth():
            header = request.headers.get("x-ms-client-principal")
            if not header:
                raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Not signed in")
            try:
                p = self.parse_principal(header)
            except Exception as e:
                logger.warning(f"Invalid X-MS-CLIENT-PRINCIPAL: {e}")
                raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Invalid sign-in information")
            role = self.role_for(p["email"], p["groups"])
            return {"user_id": p["oid"] or p["email"], "email": p["email"], "name": p["name"], "role": role,
                    "is_guest": False, "auth": "entra", "group_count": len(p["groups"])}

        if credentials is None:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Not authenticated", headers={"WWW-Authenticate": "Bearer"})
        payload = self.verify_token(credentials.credentials)
        if not payload.get("sub"):
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Token missing user ID")
        role = payload.get("role", "guest")
        return {"user_id": payload["sub"], "email": payload.get("email"), "name": None, "role": role,
                "is_guest": role == "guest", "auth": "dev"}


auth = EntraIDAuth()


async def get_signed_in_user(request: Request, credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)) -> Dict[str, Any]:
    """Signed-in user incl. role "none" (used by /api/auth/me)."""
    return auth.user_from_request(request, credentials)


async def get_current_user(user: Dict[str, Any] = Depends(get_signed_in_user)) -> Dict[str, Any]:
    """Signed-in user with an assigned role; users without a role get 403."""
    if user.get("role") in (None, "none"):
        raise HTTPException(status.HTTP_403_FORBIDDEN,
                            detail=f"{user.get('email') or 'This account'} has no access to Diving Evaluation. Please ask an administrator.")
    return user


async def get_current_admin(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    if current_user.get("role") != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return current_user


async def get_current_federation(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    if current_user.get("role") not in ("admin", "federation"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Federation access required")
    return current_user
