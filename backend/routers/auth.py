import os
import re
import secrets as pysecrets

from authlib.integrations.starlette_client import OAuth, OAuthError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, EmailStr, field_validator
from sqlmodel import Session, select

from db import get_session
from email_service import send_password_reset_email, send_verification_email
from models import User
from security import (
    COOKIE_NAME,
    SESSION_MAX_AGE,
    create_reset_token,
    create_session_token,
    create_verify_token,
    get_current_user,
    hash_password,
    read_reset_token,
    read_verify_token,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])

USERNAME_RE = re.compile(r"^[A-Za-z0-9_-]{3,32}$")

GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID")
GOOGLE_CLIENT_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET")
GOOGLE_ENABLED = bool(GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET)

oauth = OAuth()
if GOOGLE_ENABLED:
    oauth.register(
        name="google",
        client_id=GOOGLE_CLIENT_ID,
        client_secret=GOOGLE_CLIENT_SECRET,
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_kwargs={"scope": "openid email profile"},
    )


class SignupRequest(BaseModel):
    email: EmailStr
    username: str
    password: str

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        if not USERNAME_RE.match(v):
            raise ValueError("username must be 3-32 chars: letters, numbers, _ or -")
        return v.lower()

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("password must be at least 8 characters")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotRequest(BaseModel):
    email: EmailStr


class ResetRequest(BaseModel):
    token: str
    password: str

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("password must be at least 8 characters")
        return v


class TokenRequest(BaseModel):
    token: str


def set_session_cookie(response: Response, user_id: int) -> None:
    response.set_cookie(
        COOKIE_NAME,
        create_session_token(user_id),
        max_age=SESSION_MAX_AGE,
        httponly=True,
        samesite="lax",
    )


def user_out(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "email_verified": user.email_verified,
    }


@router.get("/providers")
def providers():
    return {"google": GOOGLE_ENABLED}


@router.post("/signup", status_code=201)
def signup(body: SignupRequest, response: Response, session: Session = Depends(get_session)):
    if session.exec(select(User).where(User.email == body.email)).first():
        raise HTTPException(status_code=409, detail="Email already registered")
    if session.exec(select(User).where(User.username == body.username)).first():
        raise HTTPException(status_code=409, detail="Username already taken")
    user = User(email=body.email, username=body.username, password_hash=hash_password(body.password))
    session.add(user)
    session.commit()
    session.refresh(user)
    send_verification_email(user.email, create_verify_token(user.id))
    set_session_cookie(response, user.id)
    return user_out(user)


@router.post("/login")
def login(body: LoginRequest, response: Response, session: Session = Depends(get_session)):
    user = session.exec(select(User).where(User.email == body.email)).first()
    if not user or not user.password_hash or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    set_session_cookie(response, user.id)
    return user_out(user)


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(COOKIE_NAME)
    return {"ok": True}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return user_out(user)


# ---------- email verification ----------

@router.post("/verify/request", status_code=202)
def request_verification(user: User = Depends(get_current_user)):
    if user.email_verified:
        return {"ok": True, "already_verified": True}
    send_verification_email(user.email, create_verify_token(user.id))
    return {"ok": True}


@router.post("/verify")
def confirm_verification(body: TokenRequest, session: Session = Depends(get_session)):
    user_id = read_verify_token(body.token)
    if user_id is None:
        raise HTTPException(status_code=400, detail="Invalid or expired verification link")
    user = session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=400, detail="Invalid or expired verification link")
    if not user.email_verified:
        user.email_verified = True
        session.add(user)
        session.commit()
    return {"ok": True}


# ---------- password reset ----------

@router.post("/password/forgot", status_code=202)
def forgot_password(body: ForgotRequest, session: Session = Depends(get_session)):
    user = session.exec(select(User).where(User.email == body.email)).first()
    # only send to real password accounts, but always return 202 (don't leak existence)
    if user and user.password_hash:
        send_password_reset_email(user.email, create_reset_token(user.id))
    return {"ok": True}


@router.post("/password/reset")
def reset_password(body: ResetRequest, session: Session = Depends(get_session)):
    user_id = read_reset_token(body.token)
    if user_id is None:
        raise HTTPException(status_code=400, detail="Invalid or expired reset link")
    user = session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=400, detail="Invalid or expired reset link")
    user.password_hash = hash_password(body.password)
    # resetting via emailed link also proves ownership of the address
    user.email_verified = True
    session.add(user)
    session.commit()
    return {"ok": True}


def unique_username(session: Session, base: str) -> str:
    candidate = re.sub(r"[^A-Za-z0-9_-]", "", base.lower())[:24] or "user"
    if len(candidate) < 3:
        candidate = candidate + "user"
    name = candidate
    while session.exec(select(User).where(User.username == name)).first():
        name = f"{candidate}-{pysecrets.token_hex(2)}"
    return name


@router.get("/google")
async def google_login(request: Request):
    if not GOOGLE_ENABLED:
        raise HTTPException(status_code=404, detail="Google login not configured")
    redirect_uri = str(request.url_for("google_callback"))
    return await oauth.google.authorize_redirect(request, redirect_uri)


@router.get("/google/callback")
async def google_callback(request: Request, session: Session = Depends(get_session)):
    if not GOOGLE_ENABLED:
        raise HTTPException(status_code=404, detail="Google login not configured")
    try:
        token = await oauth.google.authorize_access_token(request)
    except OAuthError:
        return RedirectResponse(url="/login.html?error=google")
    info = token.get("userinfo")
    if not info or not info.get("email"):
        return RedirectResponse(url="/login.html?error=google")

    sub, email = info["sub"], info["email"]
    user = session.exec(select(User).where(User.google_sub == sub)).first()
    if not user:
        user = session.exec(select(User).where(User.email == email)).first()
        if user:
            user.google_sub = sub  # link google to existing email account
        else:
            user = User(
                email=email,
                username=unique_username(session, email.split("@")[0]),
                google_sub=sub,
            )
        session.add(user)
        session.commit()
        session.refresh(user)

    response = RedirectResponse(url="/")
    set_session_cookie(response, user.id)
    return response
