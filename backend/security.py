import os

import bcrypt
from fastapi import Cookie, Depends, HTTPException
from itsdangerous import BadSignature, URLSafeTimedSerializer
from sqlmodel import Session

from db import get_session
from models import User

SECRET_KEY = os.environ.get("SECRET_KEY", "dev-secret-change-me")
SESSION_MAX_AGE = 60 * 60 * 24 * 30  # 30 days
COOKIE_NAME = "shorty_session"

_serializer = URLSafeTimedSerializer(SECRET_KEY, salt="shorty-session")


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
