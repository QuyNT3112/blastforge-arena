"""
JWT (HS256) & Password Security Utilities.

Compatible with Node.js `jsonwebtoken` using the shared `JWT_ACCESS_SECRET`
and `JWT_REFRESH_SECRET` environment variables so tokens issued by FastAPI
are accepted by the Node.js WebSocket game server (`/ws` & `/api/rooms`).
"""

import base64
import hashlib
import hmac
import json
import os
import time
from dataclasses import dataclass
from typing import Callable, Dict, Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

JWT_ACCESS_SECRET = os.environ.get("JWT_ACCESS_SECRET", "dev_access_secret_change_in_prod")
JWT_REFRESH_SECRET = os.environ.get("JWT_REFRESH_SECRET", "dev_refresh_secret_change_in_prod")
ACCESS_TTL_SEC = 15 * 60
REFRESH_TTL_SEC = 7 * 24 * 3600

_bearer = HTTPBearer(auto_error=False)


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(text: str) -> bytes:
    pad = "=" * (-len(text) % 4)
    return base64.urlsafe_b64decode(text + pad)


def create_jwt(payload: Dict[str, object], secret: str, ttl_sec: int) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    now = int(time.time())
    body = {**payload, "iat": now, "exp": now + ttl_sec}
    h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    b_b64 = _b64url_encode(json.dumps(body, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{b_b64}".encode("ascii")
    sig = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{h_b64}.{b_b64}.{_b64url_encode(sig)}"


def decode_jwt(token: str, secret: str) -> Dict[str, object]:
    parts = token.split(".")
    if len(parts) != 3:
        raise ValueError("Malformed JWT")
    h_b64, b_b64, s_b64 = parts
    signing_input = f"{h_b64}.{b_b64}".encode("ascii")
    expected_sig = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    actual_sig = _b64url_decode(s_b64)
    if not hmac.compare_digest(expected_sig, actual_sig):
        raise ValueError("Invalid signature")
    body = json.loads(_b64url_decode(b_b64).decode("utf-8"))
    exp = body.get("exp")
    if isinstance(exp, (int, float)) and time.time() > exp:
        raise ValueError("Token expired")
    return body


def hash_password(password: str, salt: Optional[str] = None) -> str:
    salt_hex = salt or os.urandom(16).hex()
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_hex.encode("utf-8"), 100_000)
    return f"pbkdf2_sha256${salt_hex}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    parts = stored_hash.split("$")
    if len(parts) != 3 or parts[0] != "pbkdf2_sha256":
        return False
    _, salt_hex, expected_hex = parts
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_hex.encode("utf-8"), 100_000)
    return hmac.compare_digest(dk.hex(), expected_hex)


@dataclass
class AuthUser:
    user_id: str
    username: str
    role: str


def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
) -> AuthUser:
    if creds is None or not creds.credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing authorization token")
    try:
        payload = decode_jwt(creds.credentials, JWT_ACCESS_SECRET)
        return AuthUser(
            user_id=str(payload["userId"]),
            username=str(payload["username"]),
            role=str(payload.get("role", "player")),
        )
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")


def require_roles(*allowed_roles: str) -> Callable[[AuthUser], AuthUser]:
    def _dep(user: AuthUser = Depends(get_current_user)) -> AuthUser:
        if user.role not in allowed_roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")
        return user

    return _dep
