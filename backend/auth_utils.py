import base64
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Dict, Optional, Tuple
from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from .database import get_db
from .models import User, UserSession
from .schemas import UserProfileResponse

SESSION_COOKIE_NAME = "jobtrack_session"
STATE_COOKIE_NAME = "oauth_state_nonce"
SESSION_TTL_DAYS = 7
STATE_TTL_SECONDS = 600
MAX_PENDING_STATES = 1000

_pending_states: Dict[str, dict] = {}


def get_app_url() -> str:
    return (os.getenv("APP_URL") or "http://localhost:8000").rstrip("/")


def get_redirect_uri() -> str:
    return f"{get_app_url()}/auth/callback"


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=64)
    return f"scrypt${salt.hex()}${derived.hex()}"


def verify_password(password: str, stored_hash: Optional[str]) -> bool:
    if not stored_hash or not stored_hash.startswith("scrypt$"):
        return False
    parts = stored_hash.split("$")
    if len(parts) != 3:
        return False
    try:
        salt = bytes.fromhex(parts[1])
        expected = bytes.fromhex(parts[2])
    except ValueError:
        return False
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=64)
    return hmac.compare_digest(derived, expected)


def sha256_hex(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def create_session(db: Session, user_id: int) -> str:
    raw_token = secrets.token_hex(32)
    token_hash = sha256_hex(raw_token)
    expires_at = datetime.now(timezone.utc) + timedelta(days=SESSION_TTL_DAYS)
    db.add(UserSession(token_hash=token_hash, user_id=user_id, expires_at=expires_at))
    db.commit()
    return raw_token


def delete_session(db: Session, raw_token: Optional[str]) -> None:
    if not raw_token:
        return
    token_hash = sha256_hex(raw_token)
    db.query(UserSession).filter(UserSession.token_hash == token_hash).delete()
    db.commit()


def create_oauth_state(link_user_id: Optional[int] = None) -> Tuple[str, str, str]:
    now = datetime.now(timezone.utc).timestamp()
    expired = [k for k, v in _pending_states.items() if v["expires_at"] <= now]
    for key in expired:
        _pending_states.pop(key, None)
    while len(_pending_states) >= MAX_PENDING_STATES:
        oldest = next(iter(_pending_states))
        _pending_states.pop(oldest, None)

    state = secrets.token_hex(32)
    nonce = secrets.token_hex(32)
    code_verifier = secrets.token_urlsafe(48)
    _pending_states[state] = {
        "nonce_hash": sha256_hex(nonce),
        "code_verifier": code_verifier,
        "link_user_id": link_user_id,
        "expires_at": now + STATE_TTL_SECONDS,
    }
    return state, nonce, code_verifier


def build_pkce_challenge(code_verifier: str) -> str:
    digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")


def consume_oauth_state(incoming_state: Optional[str], cookie_nonce: Optional[str]) -> Optional[dict]:
    if not incoming_state or not cookie_nonce:
        return None
    entry = _pending_states.pop(incoming_state, None)
    if not entry:
        return None
    if entry["expires_at"] <= datetime.now(timezone.utc).timestamp():
        return None
    if not hmac.compare_digest(entry["nonce_hash"], sha256_hex(cookie_nonce)):
        return None
    return entry


def serialize_user(user: User) -> UserProfileResponse:
    return UserProfileResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        avatar_url=user.avatar_url or "",
        phone=user.phone or "",
        location=user.location or "",
        headline=user.headline or "",
        linkedin_url=user.linkedin_url or "",
        portfolio_url=user.portfolio_url or "",
        auth_provider=user.auth_provider,
        has_password=bool(user.password_hash),
        google_connected=bool(user.google_sub),
        google_email=user.google_email,
        google_connected_at=user.google_connected_at,
        created_at=user.created_at,
    )


def get_optional_user(request: Request, db: Session = Depends(get_db)) -> Optional[User]:
    raw_token = request.cookies.get(SESSION_COOKIE_NAME)
    if not raw_token:
        return None
    token_hash = sha256_hex(raw_token)
    session_row = db.query(UserSession).filter(UserSession.token_hash == token_hash).first()
    if not session_row:
        return None
    now = datetime.now(timezone.utc)
    expires = session_row.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if expires <= now:
        db.delete(session_row)
        db.commit()
        return None
    return db.query(User).filter(User.id == session_row.user_id).first()


def get_current_user(user: Optional[User] = Depends(get_optional_user)) -> User:
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please sign in to continue.",
        )
    return user
