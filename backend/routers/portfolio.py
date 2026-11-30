from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, HttpUrl, field_validator
from sqlmodel import Session, select

from db import get_session
from models import Profile, User, Work, WORK_TYPES
from security import get_current_user

router = APIRouter(prefix="/api/portfolio", tags=["portfolio"])


class ContactIn(BaseModel):
    label: str | None = None
    url: str | None = None


class ProfileIn(BaseModel):
    display_name: str | None = None
    about: str | None = None
    custom_title: str | None = None
    custom_content: str | None = None
    contacts: list[ContactIn] = []


class WorkIn(BaseModel):
    type: str
    title: str
    url: HttpUrl
    description: str | None = None
    embed: bool = True
    position: int = 0

    @field_validator("type")
    @classmethod
    def validate_type(cls, v: str) -> str:
        if v not in WORK_TYPES:
            raise ValueError(f"type must be one of: {', '.join(sorted(WORK_TYPES))}")
        return v


def profile_out(profile: Profile | None) -> dict:
    contacts = []
    if profile:
        for label, url in (
            (profile.contact1_label, profile.contact1_url),
            (profile.contact2_label, profile.contact2_url),
            (profile.contact3_label, profile.contact3_url),
        ):
            if label and url:
                contacts.append({"label": label, "url": url})
    return {
        "display_name": profile.display_name if profile else None,
        "about": profile.about if profile else None,
        "custom_title": profile.custom_title if profile else None,
        "custom_content": profile.custom_content if profile else None,
        "contacts": contacts,
    }


def work_out(w: Work) -> dict:
    return {
        "id": w.id,
        "type": w.type,
        "title": w.title,
        "url": w.url,
        "description": w.description,
        "embed": w.embed,
        "position": w.position,
    }


def get_works(session: Session, user_id: int) -> list[dict]:
    works = session.exec(
        select(Work).where(Work.user_id == user_id).order_by(Work.position, Work.created_at)
    ).all()
    return [work_out(w) for w in works]


@router.get("/me")
def my_portfolio(session: Session = Depends(get_session), user: User = Depends(get_current_user)):
    profile = session.get(Profile, user.id)
    return {
        "username": user.username,
        "profile": profile_out(profile),
        "works": get_works(session, user.id),
    }


@router.put("/me")
def update_profile(
    body: ProfileIn,
    session: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    profile = session.get(Profile, user.id)
    if not profile:
        profile = Profile(user_id=user.id)
    profile.display_name = body.display_name
    profile.about = body.about
    profile.custom_title = body.custom_title
    profile.custom_content = body.custom_content
    # up to 3 contact slots; blank label/url clears that slot
    slots = (body.contacts + [ContactIn(), ContactIn(), ContactIn()])[:3]
    for i, contact in enumerate(slots, start=1):
        label = (contact.label or "").strip() or None
        url = (contact.url or "").strip() or None
        setattr(profile, f"contact{i}_label", label if url else None)
        setattr(profile, f"contact{i}_url", url if label else None)
    session.add(profile)
    session.commit()
    session.refresh(profile)
    return profile_out(profile)


@router.post("/me/works", status_code=201)
def create_work(
    body: WorkIn,
    session: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    work = Work(
        user_id=user.id,
        type=body.type,
        title=body.title,
        url=str(body.url),
        description=body.description,
        embed=body.embed,
        position=body.position,
    )
    session.add(work)
    session.commit()
    session.refresh(work)
    return work_out(work)


@router.put("/me/works/{work_id}")
def update_work(
    work_id: int,
    body: WorkIn,
    session: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    work = session.get(Work, work_id)
    if not work or work.user_id != user.id:
        raise HTTPException(status_code=404, detail="Work not found")
    work.type = body.type
    work.title = body.title
    work.url = str(body.url)
    work.description = body.description
    work.embed = body.embed
    work.position = body.position
    session.add(work)
    session.commit()
    session.refresh(work)
    return work_out(work)


@router.delete("/me/works/{work_id}", status_code=204)
def delete_work(
    work_id: int,
    session: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    work = session.get(Work, work_id)
    if not work or work.user_id != user.id:
        raise HTTPException(status_code=404, detail="Work not found")
    session.delete(work)
    session.commit()


@router.get("/{username}")
def public_portfolio(username: str, session: Session = Depends(get_session)):
    user = session.exec(select(User).where(User.username == username.lower())).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    profile = session.get(Profile, user.id)
    return {
        "username": user.username,
        "profile": profile_out(profile),
        "works": get_works(session, user.id),
    }
