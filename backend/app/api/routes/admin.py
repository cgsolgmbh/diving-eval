"""Admin API Routes."""

from fastapi import APIRouter, Depends, HTTPException, status
from app.auth.entra_id import get_current_admin

router = APIRouter()


@router.get("/admin/settings")
async def get_settings(
    current_user: dict = Depends(get_current_admin),
):
    """Get system settings (Admin only)."""
    return {
        "status": "success",
        "data": {
            "app_name": "Diving Evaluation v3",
            "version": "3.0.0",
            # TODO: Load from database
        },
    }


@router.put("/admin/settings")
async def update_settings(
    settings_data: dict,
    current_user: dict = Depends(get_current_admin),
):
    """Update system settings (Admin only)."""
    return {
        "status": "success",
        "message": "Settings updated",
        "data": settings_data,
    }


@router.get("/admin/users")
async def list_users(
    current_user: dict = Depends(get_current_admin),
):
    """List all users (Admin only)."""
    return {
        "status": "success",
        "count": 0,
        "data": [],  # TODO: Query database
    }


@router.post("/admin/users/{user_id}/role")
async def update_user_role(
    user_id: int,
    role_data: dict,
    current_user: dict = Depends(get_current_admin),
):
    """Update user role (Admin only)."""
    return {
        "status": "success",
        "message": "User role updated",
        "data": role_data,
    }


@router.post("/admin/guests/invite")
async def invite_guest(
    invite_data: dict,
    current_user: dict = Depends(get_current_admin),
):
    """
    Invite a guest (external user) via email.

    Guest can access limited data via invite link.
    """
    return {
        "status": "success",
        "message": "Guest invite sent",
        "data": invite_data,
    }
