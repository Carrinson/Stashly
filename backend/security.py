import os

import bcrypt
from fastapi import Cookie, Depends, HTTPException
from itsdangerous import BadSignature, URLSafeTimedSerializer
from sqlmodel import Session

from db import get_session
from models import User

_DEV_SECRET = "dev-secret-change-me"

# Treat it as production when APP_BASE_URL points somewhere that isn't local.
# That var has to be set on the host anyway (email links need it), so this
# needs no extra flag to remember.
_base_url = os.environ.get("APP_BASE_URL", "")
_IS_PRODUCTION = bool(_base_url) and not any(
    host in _base_url for host in ("localhost", "127.0.0.1", "0.0.0.0")
)

SECRET_KEY = os.environ.get("SECRET_KEY") or ""
if not SECRET_KEY:
    if _IS_PRODUCTION:
        raise RuntimeError(
            "SECRET_KEY is not set, but APP_BASE_URL looks like a live deployment "
            f"({_base_url!r}). Session cookies and password-reset tokens would be "
            "forgeable. Set SECRET_KEY on the host - generate one with: "
            'python -c "import secrets; print(secrets.token_urlsafe(48))"'
        )
    SECRET_KEY = _DEV_SECRET
    print(
        "[warning] SECRET_KEY is not set - using an insecure development key. "
        "Never deploy like this."
    )
SESSION_MAX_AGE = 60 * 60 * 24 * 30  # 30 days
COOKIE_NAME = "shorty_session"

_serializer = URLSafeTimedSerializer(SECRET_KEY, salt="shorty-session")

# separate serializers per purpose so a verify token can't be used as a reset token
_verify_serializer = URLSafeTimedSerializer(SECRET_KEY, salt="shorty-verify-email")
_reset_serializer = URLSafeTimedSerializer(SECRET_KEY, salt="shorty-reset-password")

VERIFY_MAX_AGE = 60 * 60 * 24  # 24 hours
RESET_MAX_AGE = 60 * 60  # 1 hour


def create_verify_token(user_id: int) -> str:
    return _verify_serializer.dumps(user_id)


def read_verify_token(token: str) -> int | None:
    try:
        return _verify_serializer.loads(token, max_age=VERIFY_MAX_AGE)
    except BadSignature:
        return None


def create_reset_token(user_id: int) -> str:
    return _reset_serializer.dumps(user_id)


def read_reset_token(token: str) -> int | None:
    try:
        return _reset_serializer.loads(token, max_age=RESET_MAX_AGE)
    except BadSignature:
        return None


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode(), password_hash.encode())


def create_session_token(user_id: int) -> str:
    return _serializer.dumps(user_id)


def get_current_user_optional(
    session: Session = Depends(get_session),
    shorty_session: str | None = Cookie(default=None),
) -> User | None:
    if not shorty_session:
        return None
    try:
        user_id = _serializer.loads(shorty_session, max_age=SESSION_MAX_AGE)
    except BadSignature:
        return None
    return session.get(User, user_id)


def get_current_user(user: User | None = Depends(get_current_user_optional)) -> User:
    if user is None:
        raise HTTPException(status_code=401, detail="Not logged in")
    return user
