"""Judges API Routes (NEW module for v3)."""

from fastapi import APIRouter, Depends, HTTPException, status
from app.auth.entra_id import get_current_user, get_current_federation

router = APIRouter()


@router.get("/judges")
async def list_judges(
    current_user: dict = Depends(get_current_user),
):
    """List all judges (by role)."""
    return {
        "status": "success",
        "count": 0,
        "data": [],  # TODO: Query database
    }


@router.get("/judges/{judge_id}")
async def get_judge(
    judge_id: int,
    current_user: dict = Depends(get_current_user),
):
    """Get a single judge by ID."""
    return {
        "status": "success",
        "data": {},  # TODO: Query database
    }


@router.post("/judges")
async def create_judge(
    judge_data: dict,
    current_user: dict = Depends(get_current_federation),
):
    """Create a new judge (Federation/Admin only)."""
    return {
        "status": "success",
        "message": "Judge created",
        "data": judge_data,
    }


@router.put("/judges/{judge_id}/status")
async def update_judge_status(
    judge_id: int,
    status_data: dict,
    current_user: dict = Depends(get_current_federation),
):
    """Update judge status (active/inactive/retired)."""
    return {
        "status": "success",
        "message": "Judge status updated",
        "data": status_data,
    }


@router.post("/judges/{judge_id}/assignments")
async def assign_judge(
    judge_id: int,
    assignment_data: dict,
    current_user: dict = Depends(get_current_federation),
):
    """Assign judge to a competition."""
    return {
        "status": "success",
        "message": "Judge assigned to competition",
        "data": assignment_data,
    }
