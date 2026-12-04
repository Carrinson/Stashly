# Stashly

A URL shortener + link-in-bio app built with FastAPI and a vanilla HTML/JS frontend. Shorten links, save bookmarks, and publish a mini portfolio page at `/u/yourname`.

## Features

**Shortener**
- Shorten any URL, with an optional custom alias and expiration (1–365 days)
- Redirect with click tracking; expired links return `410 Gone`
- QR code (SVG) for every short link
- Logged-in users own their links (only they can delete them); anonymous shortening still works

**Accounts**
- Email + password signup/login (bcrypt-hashed, signed session cookies)
- Optional "Continue with Google" (enabled when `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` env vars are set)

**Bookmarks**
- Save links with a title and note, private to your account

**Mini portfolio** (public at `/u/username`)
- Display name, About section, and one custom section (you pick its title + content)
- Works list: website/blog links, pictures, videos, or YouTube videos
- Per-work choice: preview/play inline (YouTube embeds play on the page) or plain link out

## Tech Stack

- **Backend:** FastAPI + SQLModel, served with Uvicorn
- **Database:** SQLite by default, PostgreSQL via `DATABASE_URL` (no code change)
- **Auth:** bcrypt, itsdangerous session cookies, Authlib (Google OAuth)
- **QR codes:** [segno](https://segno.readthedocs.io/) (pure Python, SVG output)
- **Frontend:** React + Vite (in `frontend/`), built into `backend/static/` and served by FastAPI via `StaticFiles`
- **Package management:** [uv](https://docs.astral.sh/uv/) (Python), npm (frontend)

## Project structure

```
SHORTY/
├── backend/          # FastAPI app (self-contained Python project)
│   ├── main.py       # app entry, routers, SPA fallback
│   ├── db.py, models.py, security.py
│   ├── routers/      # auth, links, bookmarks, portfolio
│   ├── static/       # frontend build output (gitignored)
│   ├── pyproject.toml, uv.lock, requirements.txt
│   └── shorty.db     # SQLite (gitignored, local)
├── frontend/         # React + Vite SPA
│   └── src/          # pages, components, api.js, useAuth
├── nixpacks.toml, railway.json, render.yaml   # deploy configs
└── README.md, LICENSE, .gitignore
```

## Getting Started

### Prerequisites

- Python 3.13+
- [uv](https://docs.astral.sh/uv/getting-started/installation/)
- Node.js 20+ (for the frontend)

### Setup

```bash
cd backend && uv sync && cd ..
cd frontend && npm install && npm run build && cd ..
```

### Run locally

```bash
cd backend && uv run uvicorn main:app --reload
```

Open [http://localhost:8000](http://localhost:8000) for the app, or [http://localhost:8000/docs](http://localhost:8000/docs) for the interactive API docs.

### Frontend development (hot reload)

Run the backend on port 8000 (as above), then in a second terminal:

```bash
cd frontend && npm run dev
```

Open the Vite dev server at [http://localhost:5173](http://localhost:5173) — `/api` and `/r` requests are proxied to the backend. Run `npm run build` when done to refresh `backend/static/` for the FastAPI-served version.

## API

**Auth** — `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `GET /api/auth/providers`, `GET /api/auth/google` (+ callback)

**Shortener**

| Method | Path             | Description                                                                  |
|--------|------------------|------------------------------------------------------------------------------|
| POST   | `/api/shorten`   | Body: `{"url": "...", "alias": "optional", "expires_in_days": 7}`; owned by you if logged in |
| GET    | `/r/{code}`      | Redirects to the original URL, counts clicks; `410` if expired               |
| GET    | `/api/urls`      | Lists **your** shortened links (login required)                              |
| GET    | `/api/qr/{code}` | Returns an SVG QR code for the short link                                    |
| DELETE | `/api/r/{code}`  | Deletes a link (owner-only for owned links)                                  |

**Bookmarks** — `GET/POST /api/bookmarks`, `PUT/DELETE /api/bookmarks/{id}` (login required)

**Portfolio** — `GET/PUT /api/portfolio/me`, `POST /api/portfolio/me/works`, `PUT/DELETE /api/portfolio/me/works/{id}`, public: `GET /api/portfolio/{username}` and page at `/u/{username}`

Everything is stored in `backend/shorty.db` (SQLite) by default. Set `DATABASE_URL` to a Postgres connection string to use Postgres instead — see [Database](#database).

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `SECRET_KEY` | **required in production** | Signs session cookies + email verification/reset tokens. Locally it falls back to an insecure dev key (with a warning). The app **refuses to start** if this is unset while `APP_BASE_URL` points at a non-local host. Generate one with `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `APP_BASE_URL` | in production | Public base URL used to build email links, e.g. `https://shorty.up.railway.app` (defaults to `http://localhost:8000`) |
| `SENDBYTE_API_KEY` | for emails | [SendByte](https://sendbyte.africa) API key (`sk_live_…` / `sk_test_…`). When unset, verification/reset emails are printed to the server console instead of sent (fine for local dev) |
| `EMAIL_FROM` | for emails | Sender address, e.g. `Stashly <noreply@yourdomain>` (must be a domain you've verified in SendByte for live keys) |
| `DATABASE_URL` | optional | Database connection string. Defaults to SQLite at `backend/shorty.db`. Set it to a Postgres URL in production so data survives redeploys — `postgres://`, `postgresql://` and `postgresql+psycopg://` are all accepted |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | optional | Enables "Continue with Google" (add `https://your-domain/api/auth/google/callback` as an authorized redirect URI in Google Cloud Console) |

**Email verification & password reset:** New signups get a verification email (they can use the app immediately; an unverified banner shows until they confirm). "Forgot password?" on the login page sends a reset link. Both use signed, time-limited tokens (verify: 24h, reset: 1h). With no `SENDBYTE_API_KEY` set, the email body — including the link — is logged to the server console so you can test the flow locally.

## Database

SQLite is the default and needs no setup — the file is created on first run. It lives on the
container filesystem though, so on most hosts **it is wiped on every redeploy**.

For a real deployment, point `DATABASE_URL` at a hosted Postgres. It can live anywhere - a free
tier elsewhere ([Neon](https://neon.com) gives 1 GB and needs no card) works fine, so this does not
require a paid plan on your app host:

```bash
DATABASE_URL=postgres://user:pass@host:5432/dbname
```

That is the only change required. `psycopg` is already a dependency, the app rewrites the URL to
the right driver (providers hand out `postgres://`, which SQLAlchemy rejects as-is), and the tables
are created on first boot. Local development stays on SQLite, so you don't need a database server
to run the app.

Pooled (PgBouncer) connection strings work too - the usual prepared-statement incompatibility is
handled in `backend/db.py` - and connections dropped by a free tier's idle suspend are replaced
rather than surfacing as errors.

Schema changes are applied additively on startup and logged as `[db] migration: ...`. See
[ARCHITECTURE.md](ARCHITECTURE.md) §3 for the details and trade-offs.

## Deployment

Deployable on **Pxxl**, **Render** or **Railway**.
For Pxxl (recommended — step-by-step commands, env vars and a troubleshooting table): see **[PXXL_DEPLOY.md](PXXL_DEPLOY.md)**.

This is a monorepo: the frontend (`frontend/`) builds into `backend/static/`, and only the backend is served. Both `nixpacks.toml` and `render.yaml` install Python deps from `backend/requirements.txt`, build the frontend, then start the backend from `backend/`.

### Railway

Uses [`nixpacks.toml`](nixpacks.toml) (install + build) and [`railway.json`](railway.json) (start command):

1. Push this repo to GitHub
2. On Railway, create a new project and link the repo
3. Nixpacks installs `backend/requirements.txt` + builds the frontend; start: `cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT`

### Render

Uses [`render.yaml`](render.yaml):

1. Push this repo to GitHub
2. On Render, create a new Web Service and connect the repo
3. Build: installs backend deps + builds frontend; start: `cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT`

If you update dependencies, regenerate `requirements.txt` from inside `backend/`:

```bash
cd backend && uv export --no-hashes --no-dev -o requirements.txt
```

> **Note:** The deploy configs were updated for the new `backend/`/`frontend/` split but not yet verified on a live deploy. If the first Railway build has trouble finding Python deps, the simplest fix is setting the service's build to run from the repo root (default) — the configs assume that.

## License

MIT
