import base64
import json
import os
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from urllib.parse import urlencode
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import FileResponse, HTMLResponse
from sqlalchemy import func
from sqlalchemy.orm import Session
from ..auth_utils import (
    SESSION_COOKIE_NAME,
    SESSION_TTL_DAYS,
    STATE_COOKIE_NAME,
    STATE_TTL_SECONDS,
    build_pkce_challenge,
    consume_oauth_state,
    create_oauth_state,
    create_session,
    delete_session,
    get_app_url,
    get_current_user,
    get_optional_user,
    get_redirect_uri,
    hash_password,
    serialize_user,
    verify_password,
)
from ..database import get_db
from ..models import User
from ..schemas import (
    DATA_IMAGE_RE,
    AvatarUploadRequest,
    ChangePasswordRequest,
    DeleteAccountRequest,
    LoginRequest,
    ProfileUpdateRequest,
    RegisterRequest,
    UserProfileResponse,
)
from ..seed import seed_sample_applications

router = APIRouter(tags=["Authentication & Account"])
UPLOADS_DIR = (Path(__file__).resolve().parent.parent / "uploads" / "avatars")
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
SAFE_AVATAR_FILENAME_RE = re.compile(r"^[a-f0-9-]+\.(png|jpg|webp)$")

GOOGLE_AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"
GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"


def _cookie_security_flags() -> dict:
    is_https = get_app_url().startswith("https://")
    return {
        "httponly": True,
        "secure": is_https,
        "samesite": "none" if is_https else "lax",
    }


def _set_session_cookie(response: Response, raw_token: str) -> None:
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=raw_token,
        max_age=SESSION_TTL_DAYS * 24 * 60 * 60,
        path="/",
        **_cookie_security_flags(),
    )


def _clear_session_cookie(response: Response) -> None:
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")


def _render_oauth_callback_html(success: bool, error_message: Optional[str] = None) -> str:
    payload = (
        {"type": "OAUTH_AUTH_SUCCESS"}
        if success
        else {"type": "OAUTH_AUTH_ERROR", "error": error_message or "Google authentication failed"}
    )
    safe_json = json.dumps(payload).replace("<", "\\u003c")
    status_text = (
        "Authentication successful. This window will close automatically."
        if success
        else "Authentication failed. You can close this window and try again."
    )
    return f"""<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Google Sign-In</title></head>
  <body>
    <script>
      (function () {{
        var msg = {safe_json};
        if (window.opener) {{
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        }} else {{
          window.location.href = '/';
        }}
      }})();
    </script>
    <p>{status_text}</p>
  </body>
</html>"""


@router.get("/api/auth/config")
def get_auth_config():
    client_id = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    client_secret = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()
    return {
        "google_configured": bool(client_id and client_secret),
        "callback_url": get_redirect_uri(),
    }


@router.get("/api/auth/me", response_model=UserProfileResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return serialize_user(current_user)


@router.get("/api/auth/status")
def get_auth_status(user: Optional[User] = Depends(get_optional_user)):
    return {
        "authenticated": bool(user),
        "user": serialize_user(user) if user else None,
    }


@router.post("/api/auth/register", response_model=UserProfileResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, response: Response, db: Session = Depends(get_db)):
    existing = db.query(User).filter(func.lower(User.email) == payload.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists. Please sign in instead.",
        )

    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        auth_provider="email",
        full_name=payload.full_name,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    if payload.seed_sample_data:
        seed_sample_applications(db, user_id=user.id, force=False)

    token = create_session(db, user.id)
    _set_session_cookie(response, token)
    return serialize_user(user)


@router.post("/api/auth/login", response_model=UserProfileResponse)
def login(payload: LoginRequest, response: Response, db: Session = Depends(get_db)):
    user = db.query(User).filter(func.lower(User.email) == payload.email).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.password_hash:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This account uses Google Sign-In. Please click Continue with Google.",
        )
    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    token = create_session(db, user.id)
    _set_session_cookie(response, token)
    return serialize_user(user)


@router.post("/api/auth/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    raw_token = request.cookies.get(SESSION_COOKIE_NAME)
    delete_session(db, raw_token)
    _clear_session_cookie(response)
    return {"message": "Signed out successfully."}


@router.get("/api/auth/google/url")
def get_google_auth_url(
    response: Response,
    current_user: Optional[User] = Depends(get_optional_user),
):
    client_id = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    client_secret = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()
    if not client_id or not client_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to your environment variables.",
        )

    state, nonce, code_verifier = create_oauth_state(
        link_user_id=current_user.id if current_user else None
    )
    response.set_cookie(
        key=STATE_COOKIE_NAME,
        value=nonce,
        max_age=STATE_TTL_SECONDS,
        path="/auth/callback",
        **_cookie_security_flags(),
    )

    params = urlencode(
        {
            "client_id": client_id,
            "redirect_uri": get_redirect_uri(),
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "code_challenge": build_pkce_challenge(code_verifier),
            "code_challenge_method": "S256",
            "prompt": "select_account",
        }
    )
    return {"url": f"{GOOGLE_AUTHORIZE_URL}?{params}"}


@router.get("/auth/callback", response_class=HTMLResponse)
@router.get("/auth/callback/", response_class=HTMLResponse)
async def google_oauth_callback(
    request: Request,
    code: Optional[str] = None,
    state: Optional[str] = None,
    error: Optional[str] = None,
    db: Session = Depends(get_db),
):
    state_nonce = request.cookies.get(STATE_COOKIE_NAME)
    state_entry = consume_oauth_state(state, state_nonce)

    def html_response(success: bool, msg: Optional[str] = None, code_status: int = 200):
        resp = HTMLResponse(content=_render_oauth_callback_html(success, msg), status_code=code_status)
        resp.delete_cookie(key=STATE_COOKIE_NAME, path="/auth/callback")
        return resp

    if error or not code or not state_entry:
        return html_response(False, error or "Invalid or expired OAuth state.", 400)

    client_id = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    client_secret = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()
    if not client_id or not client_secret:
        return html_response(False, "Google OAuth credentials are not configured.", 500)

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            token_resp = await client.post(
                GOOGLE_TOKEN_URL,
                data={
                    "grant_type": "authorization_code",
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "code": code,
                    "code_verifier": state_entry["code_verifier"],
                    "redirect_uri": get_redirect_uri(),
                },
            )
            token_data = token_resp.json()
            if token_resp.status_code != 200 or not token_data.get("id_token"):
                return html_response(False, "Google token exchange failed.", 400)

            verify_resp = await client.get(
                GOOGLE_TOKENINFO_URL, params={"id_token": token_data["id_token"]}
            )
            claims = verify_resp.json()
            if verify_resp.status_code != 200 or claims.get("aud") != client_id:
                return html_response(False, "Google ID token verification failed.", 400)

            google_sub = claims.get("sub")
            google_email = (claims.get("email") or "").strip().lower()
            email_verified = str(claims.get("email_verified", "")).lower() == "true"
            full_name = (claims.get("name") or "").strip()
            picture = (claims.get("picture") or "").strip()

            if (not full_name or not picture) and token_data.get("access_token"):
                ui_resp = await client.get(
                    GOOGLE_USERINFO_URL,
                    headers={"Authorization": f"Bearer {token_data['access_token']}"},
                )
                if ui_resp.status_code == 200:
                    ui = ui_resp.json()
                    full_name = full_name or (ui.get("name") or "").strip()
                    picture = picture or (ui.get("picture") or "").strip()

            if not google_sub or not google_email or not email_verified:
                return html_response(False, "A verified Google email address is required.", 400)

        now = datetime.now(timezone.utc)
        user: Optional[User] = None
        link_user_id = state_entry.get("link_user_id")

        if link_user_id:
            existing_google = db.query(User).filter(User.google_sub == google_sub).first()
            if existing_google and existing_google.id != link_user_id:
                return html_response(
                    False,
                    "This Google account is already linked to another JobTrack user.",
                    400,
                )
            user = db.query(User).filter(User.id == link_user_id).first()
            if user:
                user.google_sub = google_sub
                user.google_email = google_email
                user.google_connected_at = now
                user.auth_provider = "both" if user.password_hash else "google"
                if not user.avatar_url and picture:
                    user.avatar_url = picture
                db.commit()
                db.refresh(user)

        if not user:
            user = db.query(User).filter(User.google_sub == google_sub).first()

        if not user:
            user = db.query(User).filter(func.lower(User.email) == google_email).first()
            if user:
                user.google_sub = google_sub
                user.google_email = google_email
                user.google_connected_at = now
                user.auth_provider = "both" if user.password_hash else "google"
                if not user.avatar_url and picture:
                    user.avatar_url = picture
                db.commit()
                db.refresh(user)
            else:
                user = User(
                    email=google_email,
                    password_hash=None,
                    auth_provider="google",
                    google_sub=google_sub,
                    google_email=google_email,
                    google_connected_at=now,
                    full_name=full_name or google_email.split("@")[0],
                    avatar_url=picture,
                )
                db.add(user)
                db.commit()
                db.refresh(user)

        raw_session = create_session(db, user.id)
        resp = html_response(True, None, 200)
        _set_session_cookie(resp, raw_session)
        return resp
    except Exception:
        return html_response(False, "Could not complete Google authentication.", 500)


def _detect_image_ext(raw_bytes: bytes) -> Optional[str]:
    if len(raw_bytes) < 12:
        return None
    if raw_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if raw_bytes.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WEBP":
        return "webp"
    return None


@router.get("/api/uploads/avatars/{filename}")
def get_uploaded_avatar(filename: str):
    if not SAFE_AVATAR_FILENAME_RE.match(filename):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid avatar filename.")
    target = (UPLOADS_DIR / filename).resolve()
    if not str(target).startswith(str(UPLOADS_DIR.resolve())) or not target.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Avatar not found.")
    media = "image/png" if filename.endswith(".png") else "image/webp" if filename.endswith(".webp") else "image/jpeg"
    return FileResponse(target, media_type=media, headers={"X-Content-Type-Options": "nosniff"})


@router.post("/api/profile/avatar", status_code=status.HTTP_201_CREATED)
def upload_profile_avatar(
    payload: AvatarUploadRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    match = DATA_IMAGE_RE.match(payload.image_data.strip())
    if not match:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Please upload a valid PNG, JPEG, or WebP image.",
        )
    raw = base64.b64decode(match.group(2))
    if len(raw) == 0 or len(raw) > 1_500_000:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Profile image must be 1.5 MB or smaller.",
        )
    ext = _detect_image_ext(raw)
    if not ext:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Uploaded file is not a valid PNG, JPEG, or WebP image.",
        )
    filename = f"{uuid.uuid4()}.{ext}"
    (UPLOADS_DIR / filename).write_bytes(raw)
    avatar_url = f"/api/uploads/avatars/{filename}"
    current_user.avatar_url = avatar_url
    db.commit()
    db.refresh(current_user)
    return {"avatar_url": avatar_url, "user": serialize_user(current_user)}


@router.put("/api/profile", response_model=UserProfileResponse)
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.email and payload.email != current_user.email.lower():
        if current_user.google_sub:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Email address is verified by your connected Google account and cannot be changed here.",
            )
        conflict = (
            db.query(User)
            .filter(func.lower(User.email) == payload.email, User.id != current_user.id)
            .first()
        )
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This email address is already registered to another account.",
            )
        current_user.email = payload.email

    current_user.full_name = payload.full_name
    current_user.avatar_url = payload.avatar_url
    current_user.phone = payload.phone
    current_user.location = payload.location
    current_user.headline = payload.headline
    current_user.linkedin_url = payload.linkedin_url
    current_user.portfolio_url = payload.portfolio_url
    db.commit()
    db.refresh(current_user)
    return serialize_user(current_user)


@router.put("/api/account/password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.password_hash:
        if not payload.current_password or not verify_password(
            payload.current_password, current_user.password_hash
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Current password is incorrect.",
            )

    current_user.password_hash = hash_password(payload.new_password)
    current_user.auth_provider = "both" if current_user.google_sub else "email"
    db.commit()
    return {"message": "Password updated successfully."}


@router.delete("/api/account")
def delete_account(
    payload: DeleteAccountRequest,
    request: Request,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.confirmation.strip().upper() != "DELETE":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please type DELETE to confirm permanent account deletion.",
        )

    raw_token = request.cookies.get(SESSION_COOKIE_NAME)
    delete_session(db, raw_token)
    db.delete(current_user)
    db.commit()
    _clear_session_cookie(response)
    return {"message": "Your account and job applications have been permanently deleted."}
