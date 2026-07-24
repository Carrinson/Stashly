from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, HttpUrl
from sqlmodel import Session, select

from db import get_session
from models import Bookmark, User
from security import get_current_user

router = APIRouter(prefix="/api/bookmarks", tags=["bookmarks"])


class BookmarkIn(BaseModel):
    url: HttpUrl
    title: str | None = None
    note: str | None = None


def bookmark_out(b: Bookmark) -> dict:
    return {
        "id": b.id,
        "url": b.url,
        "title": b.title,
        "note": b.note,
        "created_at": b.created_at.isoformat(),
    }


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
    bookmark = Bookmark(user_id=user.id, url=str(body.url), title=body.title, note=body.note)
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
    bookmark.url = str(body.url)
    bookmark.title = body.title
    bookmark.note = body.note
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
