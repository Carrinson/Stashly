"""Central configuration: reads .env for local dev, the environment in production.

Precedence: real environment variables > backend/.env > repo-root .env.
load_dotenv() never overrides an already-set variable, so the host always wins.
"""

import os
from pathlib import Path

from dotenv import load_dotenv

_BACKEND_DIR = Path(__file__).resolve().parent

load_dotenv(_BACKEND_DIR / ".env")
load_dotenv(_BACKEND_DIR.parent / ".env")


# ---------- app ----------

APP_BASE_URL = os.environ.get("APP_BASE_URL", "http://localhost:8000").rstrip("/")

# Treat it as production when APP_BASE_URL points somewhere that isn't local.
# That var has to be set on the host anyway (email links need it), so this
# needs no extra flag to remember.
IS_PRODUCTION = not any(
    host in APP_BASE_URL for host in ("localhost", "127.0.0.1", "0.0.0.0")
)


# ---------- security ----------

_DEV_SECRET = "dev-secret-change-me"

SECRET_KEY = os.environ.get("SECRET_KEY") or ""
if not SECRET_KEY:
    if IS_PRODUCTION:
        raise RuntimeError(
            "SECRET_KEY is not set, but APP_BASE_URL looks like a live deployment "
            f"({APP_BASE_URL!r}). Session cookies and password-reset tokens would be "
            "forgeable. Set SECRET_KEY on the host - generate one with: "
            'python -c "import secrets; print(secrets.token_urlsafe(48))"'
        )
    SECRET_KEY = _DEV_SECRET
    print(
        "[warning] SECRET_KEY is not set - using an insecure development key. "
        "Never deploy like this."
    )


# ---------- database ----------

# Env-driven so moving to Postgres later is a config change, not a code change:
#   DATABASE_URL=postgresql+psycopg://user:pass@host:5432/dbname
DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///shorty.db")


# ---------- email (SendByte) ----------

SENDBYTE_API_KEY = os.environ.get("SENDBYTE_API_KEY")
EMAIL_FROM = os.environ.get("EMAIL_FROM", "Stashly <noreply@sendbyte.africa>")
EMAIL_ENABLED = bool(SENDBYTE_API_KEY)


# ---------- Google OAuth ----------

GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID")
GOOGLE_CLIENT_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET")
GOOGLE_ENABLED = bool(GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET)
