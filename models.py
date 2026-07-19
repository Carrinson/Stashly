from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    email: str = Field(unique=True, index=True)
    username: str = Field(unique=True, index=True)
    password_hash: str | None = None  # None for Google-only accounts
    google_sub: str | None = Field(default=None, index=True)
    created_at: datetime = Field(default_factory=utcnow)


class Link(SQLModel, table=True):
    code: str = Field(primary_key=True)
    url: str
    clicks: int = 0
    created_at: datetime = Field(default_factory=utcnow)
    expires_at: datetime | None = None
    owner_id: int | None = Field(default=None, foreign_key="user.id", index=True)


class Bookmark(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    url: str
    title: str | None = None
    note: str | None = None
    created_at: datetime = Field(default_factory=utcnow)


class Profile(SQLModel, table=True):
    user_id: int = Field(primary_key=True, foreign_key="user.id")
    display_name: str | None = None
    about: str | None = None
    custom_title: str | None = None
    custom_content: str | None = None


WORK_TYPES = {"link", "image", "video", "youtube"}


class Work(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    type: str  # link | image | video | youtube
    title: str
    url: str
    description: str | None = None
    embed: bool = True  # youtube/media: play inline vs redirect out
    position: int = 0
    created_at: datetime = Field(default_factory=utcnow)
