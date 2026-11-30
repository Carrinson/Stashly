from sqlmodel import Session, SQLModel, create_engine
from sqlalchemy import text

DATABASE_URL = "sqlite:///shorty.db"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})


def get_session():
    with Session(engine) as session:
        yield session


def init_db():
    SQLModel.metadata.create_all(engine)
    # naive migrations: add columns that older databases are missing
    with engine.connect() as conn:
        link_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(link)"))]
        if "owner_id" not in link_cols:
            conn.execute(text("ALTER TABLE link ADD COLUMN owner_id INTEGER"))
        bookmark_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(bookmark)"))]
        if "section_id" not in bookmark_cols:
            conn.execute(text("ALTER TABLE bookmark ADD COLUMN section_id INTEGER"))
        user_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(user)"))]
        if "email_verified" not in user_cols:
            conn.execute(text("ALTER TABLE user ADD COLUMN email_verified BOOLEAN DEFAULT 0"))
        profile_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(profile)"))]
        for i in (1, 2, 3):
            if f"contact{i}_label" not in profile_cols:
                conn.execute(text(f"ALTER TABLE profile ADD COLUMN contact{i}_label VARCHAR"))
                conn.execute(text(f"ALTER TABLE profile ADD COLUMN contact{i}_url VARCHAR"))
        conn.commit()
