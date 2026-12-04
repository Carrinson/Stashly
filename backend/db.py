"""Database engine + schema setup.

The URL comes from config (so the environment decides SQLite vs Postgres), and
everything below is written to work on both dialects.
"""

from sqlalchemy import inspect, text
from sqlmodel import Session, SQLModel, create_engine

from config import DATABASE_URL


def _normalise(url: str) -> str:
    """Managed Postgres providers hand out URLs SQLAlchemy can't use as-is.

    `postgres://` is not a registered dialect name at all, and bare
    `postgresql://` resolves to psycopg2, which we don't install. Both are
    rewritten to the psycopg (v3) driver.
    """
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


DATABASE_URL = _normalise(DATABASE_URL)
IS_SQLITE = DATABASE_URL.startswith("sqlite")

if IS_SQLITE:
    # check_same_thread is a SQLite-only flag: FastAPI serves requests from a
    # threadpool, and SQLite otherwise refuses a connection used off-thread.
    engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
else:
    engine = create_engine(
        DATABASE_URL,
        # pool_pre_ping discards connections a managed Postgres has closed
        # while idle, which otherwise surfaces as a random 500 on the next
        # request. Free tiers suspend compute after ~5 min idle, so this is the
        # normal case there, not an edge case; pool_recycle retires connections
        # on the same timescale rather than waiting to discover they are dead.
        pool_pre_ping=True,
        pool_recycle=300,
        # Free Postgres is usually handed out as a *pooled* (PgBouncer) URL.
        # In transaction pooling mode a connection is not stably yours between
        # statements, so psycopg3's automatic prepared statements - it starts
        # preparing after a query is reused a few times - fail later with
        # "prepared statement already exists". Disabling them costs very little
        # at this scale and makes both the pooled and direct URLs just work.
        connect_args={"prepare_threshold": None},
    )


def get_session():
    with Session(engine) as session:
        yield session


def init_db():
    SQLModel.metadata.create_all(engine)

    # Naive migrations: add columns older databases are missing. The inspector
    # is dialect-agnostic (PRAGMA table_info would be SQLite-only), and every
    # identifier is quoted because "user" is a reserved word in Postgres.
    inspector = inspect(engine)

    def columns(table: str) -> set[str]:
        if not inspector.has_table(table):
            return set()
        return {col["name"] for col in inspector.get_columns(table)}

    pending: list[str] = []

    if "owner_id" not in (link := columns("link")) and link:
        pending.append('ALTER TABLE "link" ADD COLUMN "owner_id" INTEGER')
    if "section_id" not in (bookmark := columns("bookmark")) and bookmark:
        pending.append('ALTER TABLE "bookmark" ADD COLUMN "section_id" INTEGER')
    if "email_verified" not in (user := columns("user")) and user:
        pending.append(
            'ALTER TABLE "user" ADD COLUMN "email_verified" BOOLEAN DEFAULT FALSE'
        )
    # Checked per column, not per pair: keying both off the _label check would
    # try to re-add an _url column that already exists, and fail the boot.
    profile = columns("profile")
    if profile:
        for i in (1, 2, 3):
            for suffix in ("label", "url"):
                if f"contact{i}_{suffix}" not in profile:
                    pending.append(
                        f'ALTER TABLE "profile" ADD COLUMN "contact{i}_{suffix}" VARCHAR'
                    )

    if not pending:
        return

    with engine.begin() as conn:
        for statement in pending:
            conn.execute(text(statement))
            # flush: stdout is block-buffered off a tty, so without this the
            # line never reaches the host's deploy log.
            print(f"[db] migration: {statement}", flush=True)
