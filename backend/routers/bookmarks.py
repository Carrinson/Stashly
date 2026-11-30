from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, HttpUrl
from sqlmodel import Session, select

from db import get_session
from models import Bookmark, BookmarkSection, User
from security import get_current_user

router = APIRouter(prefix="/api/bookmarks", tags=["bookmarks"])


class SectionIn(BaseModel):
    name: str
    position: int = 0


class BookmarkIn(BaseModel):
    url: HttpUrl
    title: str | None = None
    note: str | None = None
    section_id: int | None = None


def section_out(s: BookmarkSection) -> dict:
    return {"id": s.id, "name": s.name, "position": s.position}


def bookmark_out(b: Bookmark) -> dict:
    return {
        "id": b.id,
        "url": b.url,
        "title": b.title,
        "note": b.note,
        "section_id": b.section_id,
        "created_at": b.created_at.isoformat(),
    }


def owned_section(session: Session, user: User, section_id: int) -> BookmarkSection:
    section = session.get(BookmarkSection, section_id)
    if not section or section.user_id != user.id:
        raise HTTPException(status_code=404, detail="Section not found")
    return section


# ---------- sections (declared before /{bookmark_id} routes) ----------

@router.get("/sections")
def list_sections(session: Session = Depends(get_session), user: User = Depends(get_current_user)):
    sections = session.exec(
        select(BookmarkSection)
        .where(BookmarkSection.user_id == user.id)
        .order_by(BookmarkSection.position, BookmarkSection.created_at)
    ).all()
    return [section_out(s) for s in sections]


@router.post("/sections", status_code=201)
def create_section(
    body: SectionIn,
    session: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Section name cannot be empty")
    section = BookmarkSection(user_id=user.id, name=name, position=body.position)
    session.add(section)
    session.commit()
    session.refresh(section)
    return section_out(section)


@router.put("/sections/{section_id}")
def update_section(
    section_id: int,
    body: SectionIn,
    session: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    section = owned_section(session, user, section_id)
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Section name cannot be empty")
    section.name = name
    section.position = body.position
    session.add(section)
    session.commit()
    session.refresh(section)
    return section_out(section)


@router.delete("/sections/{section_id}", status_code=204)
def delete_section(
    section_id: int,
    session: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    section = owned_section(session, user, section_id)
    # keep the bookmarks: move them to Uncategorized (section_id -> None)
    orphans = session.exec(
        select(Bookmark).where(Bookmark.user_id == user.id, Bookmark.section_id == section_id)
    ).all()
    for b in orphans:
        b.section_id = None
        session.add(b)
    session.delete(section)
    session.commit()


# ---------- bookmarks ----------

@router.get("")
def list_bookmarks(session: Session = Depends(get_session), user: User = Depends(get_current_user)):
    bookmarks = session.exec(
        select(Bookmark).where(Bookmark.user_id == user.id).order_by(Bookmark.created_at.desc())
    ).all()
    return [bookmark_out(b) for b in bookmarks]


@router.post("", status_code=201)
def create_bookmark(
    body: BookmarkIn,
    session: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    if body.section_id is not None:
        owned_section(session, user, body.section_id)
    bookmark = Bookmark(
        user_id=user.id,
        url=str(body.url),
        title=body.title,
        note=body.note,
        section_id=body.section_id,
    )
    session.add(bookmark)
    session.commit()
    session.refresh(bookmark)
    return bookmark_out(bookmark)


@router.put("/{bookmark_id}")
def update_bookmark(
    bookmark_id: int,
    body: BookmarkIn,
    session: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    bookmark = session.get(Bookmark, bookmark_id)
    if not bookmark or bookmark.user_id != user.id:
        raise HTTPException(status_code=404, detail="Bookmark not found")
    if body.section_id is not None:
        owned_section(session, user, body.section_id)
    bookmark.url = str(body.url)
    bookmark.title = body.title
    bookmark.note = body.note
    bookmark.section_id = body.section_id
    session.add(bookmark)
    session.commit()
    session.refresh(bookmark)
    return bookmark_out(bookmark)


@router.delete("/{bookmark_id}", status_code=204)
def delete_bookmark(
    bookmark_id: int,
    session: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    bookmark = session.get(Bookmark, bookmark_id)
    if not bookmark or bookmark.user_id != user.id:
        raise HTTPException(status_code=404, detail="Bookmark not found")
    session.delete(bookmark)
    session.commit()
