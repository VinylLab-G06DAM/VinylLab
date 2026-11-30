from fastapi import APIRouter

from models.admin_auth import AdminLogin, AdminLoginResponse, authenticate_admin

router = APIRouter()


@router.post("/admin/login", response_model=AdminLoginResponse, responses={401: {"description": "Invalid credentials"}})
def admin_login(payload: AdminLogin) -> AdminLoginResponse:
    return authenticate_admin(payload)
