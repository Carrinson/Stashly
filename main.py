import io
import re
import secrets
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

import segno
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, HttpUrl, field_validator
from sqlmodel import Field, Session, SQLModel, create_engine, select

DATABASE_URL = "sqlite:///shorty.db"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})

ALIAS_RE = re.compile(r"^[A-Za-z0-9_-]{3,32}$")


class Link(SQLModel, table=True):
    code: str = Field(primary_key=True)
    url: str
    clicks: int = 0
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    expires_at: datetime | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    SQLModel.metadata.create_all(engine)
    yield


app = FastAPI(title="URL Shortener", lifespan=lifespan)


def get_session():
    with Session(engine) as session:
        yield session


class ShortenRequest(BaseModel):
    url: HttpUrl
    alias: str | None = None
    expires_in_days: int | None = None

    @field_validator("alias")
    @classmethod
    def validate_alias(cls, v: str | None) -> str | None:
        if v is not None and not ALIAS_RE.match(v):
            raise ValueError("alias must be 3-32 chars: letters, numbers, _ or -")
        return v

    @field_validator("expires_in_days")
    @classmethod
    def validate_expiry(cls, v: int | None) -> int | None:
        if v is not None and not (1 <= v <= 365):
            raise ValueError("expires_in_days must be between 1 and 365")
        return v


def make_short_url(code: str) -> str:
    return f"/r/{code}"


def is_expired(link: Link) -> bool:
    if link.expires_at is None:
        return False
    expires_at = link.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    return expires_at <= datetime.now(timezone.utc)


def link_to_dict(link: Link) -> dict:
    return {
        "code": link.code,
        "url": link.url,
        "clicks": link.clicks,
        "short_url": make_short_url(link.code),
        "created_at": link.created_at.isoformat(),
        "expires_at": link.expires_at.isoformat() if link.expires_at else None,
        "expired": is_expired(link),
    }


@app.post("/api/shorten", status_code=201)
def shorten(body: ShortenRequest, session: Session = Depends(get_session)):
    if body.alias:
        if session.get(Link, body.alias):
            raise HTTPException(status_code=409, detail="Alias already taken")
        code = body.alias
    else:
        code = secrets.token_urlsafe(6)[:6]
        while session.get(Link, code):
            code = secrets.token_urlsafe(6)[:6]

    expires_at = None
    if body.expires_in_days:
        expires_at = datetime.now(timezone.utc) + timedelta(days=body.expires_in_days)

    link = Link(code=code, url=str(body.url), expires_at=expires_at)
    session.add(link)
    session.commit()
    session.refresh(link)
    return link_to_dict(link)


@app.get("/api/urls")
def list_urls(session: Session = Depends(get_session)):
    links = session.exec(select(Link).order_by(Link.created_at.desc())).all()
    return [link_to_dict(link) for link in links]


@app.delete("/api/r/{code}", status_code=204)
def delete(code: str, session: Session = Depends(get_session)):
    link = session.get(Link, code)
    if not link:
        raise HTTPException(status_code=404, detail="Short code not found")
    session.delete(link)
    session.commit()


@app.get("/api/qr/{code}")
def qr_code(code: str, request: Request, session: Session = Depends(get_session)):
    link = session.get(Link, code)
    if not link:
        raise HTTPException(status_code=404, detail="Short code not found")
    full_url = str(request.base_url).rstrip("/") + make_short_url(code)
    buf = io.BytesIO()
    segno.make(full_url, error="m").save(buf, kind="svg", scale=4)
    return Response(content=buf.getvalue(), media_type="image/svg+xml")


@app.get("/r/{code}")
def redirect(code: str, session: Session = Depends(get_session)):
    link = session.get(Link, code)
    if not link:
        raise HTTPException(status_code=404, detail="Short code not found")
    if is_expired(link):
        raise HTTPException(status_code=410, detail="This short link has expired")
    link.clicks += 1
    session.add(link)
    session.commit()
    return RedirectResponse(url=link.url, status_code=307)


app.mount("/", StaticFiles(directory="static", html=True), name="static")
