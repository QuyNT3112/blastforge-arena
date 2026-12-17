"""FastAPI router for Auth & User Account endpoints (/api/auth/*)."""

import time
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.security import (
    ACCESS_TTL_SEC,
    JWT_ACCESS_SECRET,
    JWT_REFRESH_SECRET,
    REFRESH_TTL_SEC,
    AuthUser,
    create_jwt,
    decode_jwt,
    get_current_user,
    hash_password,
    verify_password,
)
from app.core.store import _now_iso, platform_store

router = APIRouter(prefix="/api/auth", tags=["Platform Auth"])


class RegisterRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=24, pattern=r"^[a-zA-Z0-9_]+$")
    email: str = Field(..., pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(..., min_length=6, max_length=100)


class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=1)
    password: str = Field(..., min_length=1)
    deviceIdentifier: Optional[str] = None


class RefreshRequest(BaseModel):
    refreshToken: str = Field(..., min_length=10)
    deviceIdentifier: Optional[str] = None


class LogoutRequest(BaseModel):
    refreshToken: Optional[str] = None


def _issue_tokens(user: dict, device_id: Optional[str] = None) -> dict:
    payload = {"userId": user["id"], "username": user["username"], "role": user["role"]}
    access_token = create_jwt(payload, JWT_ACCESS_SECRET, ACCESS_TTL_SEC)
    refresh_token = create_jwt({**payload, "jti": str(uuid.uuid4())}, JWT_REFRESH_SECRET, REFRESH_TTL_SEC)
    token_hash = platform_store.hash_refresh_token(refresh_token)
    platform_store.refresh_tokens[token_hash] = {
        "userId": user["id"],
        "deviceIdentifier": device_id,
        "revoked": False,
        "expiresAt": time.time() + REFRESH_TTL_SEC,
    }
    return {"accessToken": access_token, "refreshToken": refresh_token}


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(body: RegisterRequest) -> dict:
    if platform_store.find_user_by_identifier(body.username) or platform_store.find_user_by_identifier(body.email):
        raise HTTPException(status_code=400, detail="Username or email already exists")

    uid = f"user-{uuid.uuid4()}"
    user = {
        "id": uid,
        "username": body.username,
        "normalizedEmail": body.email.lower(),
        "passwordHash": hash_password(body.password),
        "role": "player",
        "accountStatus": "active",
        "createdAt": _now_iso(),
    }
    platform_store.users[uid] = user
    platform_store.init_user_records(uid, body.username)
    tokens = _issue_tokens(user)
    return {
        "user": {"id": user["id"], "username": user["username"], "role": user["role"]},
        **tokens,
    }


@router.post("/login")
def login(body: LoginRequest) -> dict:
    user = platform_store.find_user_by_identifier(body.identifier)
    if not user or not verify_password(body.password, user["passwordHash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if user["accountStatus"] != "active":
        raise HTTPException(status_code=401, detail=f"Account is {user['accountStatus']}")

    tokens = _issue_tokens(user, body.deviceIdentifier)
    return {
        "user": {"id": user["id"], "username": user["username"], "role": user["role"]},
        **tokens,
    }


@router.post("/refresh")
def refresh(body: RefreshRequest) -> dict:
    try:
        decode_jwt(body.refreshToken, JWT_REFRESH_SECRET)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid refresh token")

    token_hash = platform_store.hash_refresh_token(body.refreshToken)
    record = platform_store.refresh_tokens.get(token_hash)
    if not record or record["revoked"] or time.time() > record["expiresAt"]:
        raise HTTPException(status_code=401, detail="Refresh token revoked or expired")

    record["revoked"] = True
    user = platform_store.users.get(record["userId"])
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return _issue_tokens(user, body.deviceIdentifier)


@router.post("/logout")
def logout(body: Optional[LogoutRequest] = None) -> dict:
    if body and body.refreshToken:
        token_hash = platform_store.hash_refresh_token(body.refreshToken)
        if token_hash in platform_store.refresh_tokens:
            platform_store.refresh_tokens[token_hash]["revoked"] = True
    return {"success": True}


@router.get("/me")
def me(current_user: AuthUser = Depends(get_current_user)) -> dict:
    uid = current_user.user_id
    user = platform_store.users.get(uid)
    return {
        "user": {
            "id": user["id"],
            "username": user["username"],
            "role": user["role"],
            "status": user["accountStatus"],
        }
        if user
        else None,
        "profile": platform_store.profiles.get(uid),
        "wallets": platform_store.wallets.get(uid),
        "progression": platform_store.progression.get(uid),
        "stats": platform_store.stats.get(uid),
        "equipment": platform_store.equipment.get(uid),
    }
