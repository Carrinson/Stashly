from sqlmodel import Session, SQLModel, create_engine
from sqlalchemy import text

DATABASE_URL = "sqlite:///shorty.db"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})


def get_session():
    with Session(engine) as session:
        yield session


def init_db():
    SQLModel.metadata.create_all(engine)
    # naive migration: add owner_id to pre-v3 link table if missing
    with engine.connect() as conn:
        cols = [row[1] for row in conn.execute(text("PRAGMA table_info(link)"))]
        if "owner_id" not in cols:
            conn.execute(text("ALTER TABLE link ADD COLUMN owner_id INTEGER"))
            conn.commit()
