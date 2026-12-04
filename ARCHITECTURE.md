# Stashly — Architecture & Decision Log

A walkthrough of how Stashly is built, focused on the backend: what each piece does, **why** that approach was chosen, and **what else we could have used**.

---

## 1. What we built, in order

| Version | What landed |
|---|---|
| **v1** | FastAPI URL shortener, in-memory `dict` storage |
| **v2** | SQLite persistence (SQLModel), link expiration, QR codes |
| **v3** | User accounts (email + Google), bookmarks with sections, mini portfolio at `/u/username`, email verification + password reset |
| **Frontend** | Vanilla JS → React + Vite SPA, then a full visual redesign from a Claude Design spec |
| **Rename** | SHORTY → Stashly (user-facing only) |

The app is a **monorepo**: `frontend/` builds into `backend/static/`, and only the backend is deployed.

```
Stashly/
├── backend/            # FastAPI app (self-contained Python project)
│   ├── main.py         # app assembly, SPA fallbacks, static mount
│   ├── db.py           # engine, session dependency, migrations
│   ├── models.py       # SQLModel tables
│   ├── security.py     # hashing, session cookies, token helpers, auth deps
│   ├── email_service.py# SendByte integration + dev console fallback
│   ├── routers/        # auth, links, bookmarks, portfolio
│   └── static/         # frontend build output (gitignored)
├── frontend/           # React + Vite SPA
└── nixpacks.toml, railway.json, render.yaml
```

---

## 2. Stack choices

| Choice | Why | Alternatives considered |
|---|---|---|
| **FastAPI** | Async, automatic OpenAPI docs at `/docs`, Pydantic validation built in, minimal boilerplate | **Django** — batteries-included (admin, ORM, auth) but far heavier for a small app; **Flask** — lighter but you assemble validation/docs/typing yourself |
| **SQLModel** | One class is both the Pydantic model *and* the SQLAlchemy table — no duplicate schema definitions. Written by FastAPI's author, so it fits naturally | **Raw SQLAlchemy** — more powerful/mature, but you write ORM models *and* Pydantic schemas separately; **Tortoise ORM** — async-native; **raw SQL** — no dependency but manual mapping |
| **SQLite, with Postgres supported** | SQLite needs no external service and is ideal locally; the URL is env-driven, so a real deploy points `DATABASE_URL` at managed **Postgres** and gets data that survives redeploys (§3) | **Postgres only** — one less code path, but it forces every contributor to run a database server to boot the app |
| **uv** | Fast dependency resolution, lockfile-based reproducibility (and your stated preference) | pip + venv, Poetry, PDM |
| **segno** | Pure-Python QR generation, no system dependencies, outputs SVG | `qrcode` + Pillow — needs Pillow (a C-extension image library) for raster output |

---

## 3. Database layer (`db.py`)

```python
DATABASE_URL = _normalise(DATABASE_URL)      # from config.py / the environment
IS_SQLITE = DATABASE_URL.startswith("sqlite")

if IS_SQLITE:
    engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
else:
    engine = create_engine(DATABASE_URL, pool_pre_ping=True, pool_recycle=300)


def get_session():
    with Session(engine) as session:
        yield session
```

**The URL is read from the environment, so the dialect is a deploy-time choice.** Locally it stays SQLite; setting `DATABASE_URL` to a Postgres URL switches the whole app over with no code change. The engine arguments have to differ by dialect, though — the next three points are why.

**`_normalise()` rewrites the URL.** Managed Postgres providers hand out URLs SQLAlchemy cannot use as-is: `postgres://` is not a registered dialect name at all (it raises `NoSuchModuleError`), and a bare `postgresql://` resolves to **psycopg2**, which this project does not install. Both are rewritten to `postgresql+psycopg://` (psycopg 3). This is worth doing in code rather than in the docs, because the provider's copy-paste URL is the one people will actually paste.

**`pool_pre_ping` / `pool_recycle` are Postgres-only.** A managed Postgres closes connections that have been idle, and the pool does not notice — the next request to borrow a dead connection fails. `pool_pre_ping` issues a cheap liveness check on checkout and transparently replaces dead connections; `pool_recycle=300` retires them after five minutes anyway. Neither is meaningful for SQLite, which has no network layer to drop.

**`check_same_thread: False`** — SQLite by default refuses to use a connection from a different thread than the one that created it. FastAPI runs sync endpoints in a threadpool, so requests land on different threads. This flag relaxes that check; it's safe here because SQLAlchemy's connection pool hands each request its own connection.

**`get_session` is a generator dependency.** FastAPI calls it per request, injects the yielded `Session`, and runs the cleanup after the response — so sessions are always closed even if the endpoint raises:

```python
@router.get("/api/bookmarks")
def list_bookmarks(session: Session = Depends(get_session), ...):
```

*Why this pattern:* it makes every endpoint's dependencies explicit and trivially testable — you can override `get_session` in tests to point at an in-memory DB.
*Alternative:* a global session or middleware-managed session — simpler to write, but leaks state between requests and is harder to test.

### Migrations — a deliberate shortcut

```python
def init_db():
    SQLModel.metadata.create_all(engine)
    inspector = inspect(engine)

    def columns(table: str) -> set[str]:
        if not inspector.has_table(table):
            return set()
        return {col["name"] for col in inspector.get_columns(table)}

    pending: list[str] = []
    if "owner_id" not in (link := columns("link")) and link:
        pending.append('ALTER TABLE "link" ADD COLUMN "owner_id" INTEGER')
    ...
    with engine.begin() as conn:
        for statement in pending:
            conn.execute(text(statement))
            print(f"[db] migration: {statement}", flush=True)
```

`create_all` creates *missing tables* but never alters existing ones. Each version added columns to tables that already had data (v3 added `owner_id` to `link`, `section_id` to `bookmark`, `email_verified` to `user`, six contact columns to `profile`). This hand-rolled check reads the table schema and adds anything missing — so **an existing database upgrades in place instead of being wiped**.

Three details make it work on Postgres as well as SQLite:

- **SQLAlchemy's `inspect()` instead of `PRAGMA table_info`.** `PRAGMA` is SQLite-only syntax; against Postgres it is a syntax error, so the original version would have crashed on boot. The inspector asks each dialect in its own language (`information_schema` on Postgres) and returns the same answer.
- **Every identifier is double-quoted.** `user` is a *reserved word* in Postgres, so `ALTER TABLE user ...` fails there while working fine in SQLite. `"user"` is valid in both.
- **`DEFAULT FALSE`, not `DEFAULT 0`.** Postgres will not coerce an integer literal to `boolean`. SQLite has accepted the `FALSE` keyword since 3.23, so the stricter spelling is the portable one.

The statements are collected into a list first and applied inside a single `engine.begin()` block, which commits once as a transaction (the old code called `conn.commit()` on a non-transactional `connect()`). The `flush=True` on the log line matters in production: stdout is block-buffered when it is not a terminal, so without it the migration lines never reach the host's deploy log — this was observed, not theorised.

**Why this approach:** zero dependencies, runs automatically on startup, and for a solo project the whole migration history is ~12 readable lines.

**The honest trade-off:** this only handles *additive* changes. It can't rename or drop columns, change types, or backfill data, and there's no version history or rollback.

**Alternative — Alembic** (the standard SQLAlchemy migration tool): generates versioned migration scripts, supports upgrade/downgrade, and handles complex schema changes. It's the right answer the moment the schema gets non-trivial or multiple people work on it. The cost is a migrations directory, a CLI step in the deploy, and more ceremony per change.

---

## 4. Models (`models.py`)

```python
class User(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    email: str = Field(unique=True, index=True)
    username: str = Field(unique=True, index=True)
    password_hash: str | None = None  # None for Google-only accounts
    google_sub: str | None = Field(default=None, index=True)
    email_verified: bool = False
    created_at: datetime = Field(default_factory=utcnow)
```

Notable decisions:

**`password_hash` is nullable.** A user who signed up with Google has no password. Making this optional (rather than storing a dummy hash) means the login endpoint can explicitly reject password login for Google-only accounts:

```python
if not user or not user.password_hash or not verify_password(...):
    raise HTTPException(status_code=401, detail="Invalid email or password")
```

**`google_sub`** stores Google's stable subject ID — *not* the email. Emails can change; `sub` never does, so it's the correct join key.

**`Link.owner_id` is nullable** — anonymous shortening still works (as it did in v1/v2), and pre-v3 links that predate accounts remain valid. Ownership is enforced only when a link *has* an owner:

```python
# ownerless (legacy/anonymous) links stay deletable; owned links are owner-only
if link.owner_id is not None and link.owner_id != user.id:
    raise HTTPException(status_code=403, detail="Not your link")
```

**`Link.code` is the primary key** (not an auto-increment `id`). The short code *is* the identity of the link, so lookups on the hot path (`GET /r/{code}`) are primary-key lookups with no secondary index needed.

**Contacts as three column pairs, not a table:**

```python
contact1_label: str | None = None
contact1_url: str | None = None
contact2_label: str | None = None
...
```

*Why:* the requirement was a hard maximum of three. Three fixed slots means no join, no ordering logic, and the whole profile is one row.
*Alternative:* a `Contact` table with a foreign key — the "correct" normalized design, and what you'd want if the limit were ever lifted or contacts needed reordering. The API deliberately hides this choice behind a list, so switching later wouldn't change the JSON:

```python
def profile_out(profile):
    contacts = []
    for label, url in ((profile.contact1_label, profile.contact1_url), ...):
        if label and url:
            contacts.append({"label": label, "url": url})
```

---

## 5. Authentication (`security.py`)

### Password hashing — bcrypt

```python
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode(), password_hash.encode())
```

bcrypt is deliberately slow and salts automatically (`gensalt()` generates a unique salt per password, stored inside the hash string). That defeats rainbow tables and makes brute-forcing expensive.

*Alternative:* **Argon2** (winner of the Password Hashing Competition, memory-hard, resists GPU attacks better) — the stronger modern choice, via `argon2-cffi`. bcrypt was chosen for ubiquity and zero-config; either is defensible. **Never** a bare SHA-256 — it's designed to be fast, which is exactly wrong for passwords.

### Sessions — signed cookies, not JWT

```python
_serializer = URLSafeTimedSerializer(SECRET_KEY, salt="shorty-session")

def create_session_token(user_id: int) -> str:
    return _serializer.dumps(user_id)
```

The cookie contains the user ID plus a timestamp and an HMAC signature. The server can verify it wasn't tampered with **without any server-side session store**.

```python
response.set_cookie(
    COOKIE_NAME, create_session_token(user_id),
    max_age=SESSION_MAX_AGE, httponly=True, samesite="lax",
)
```

- **`httponly=True`** — JavaScript can't read the cookie, so an XSS bug can't exfiltrate the session.
- **`samesite="lax"`** — blocks CSRF on cross-site POSTs while still allowing the cookie on top-level navigations. `strict` would break the **Google OAuth redirect back** into the app; `none` would be needed only for a cross-origin frontend (see §10).

*Why not JWT:* JWTs carry claims and are the right call when a *separate* service must validate tokens without calling you. Here the same app issues and reads them, so a signed ID is simpler and smaller. Both share the same weakness — **you can't revoke an issued token** without extra state.
*Alternative:* server-side sessions (Redis/DB). Revocable and can hold more state, at the cost of a store and a lookup per request.

### Two dependencies: optional vs required

```python
def get_current_user_optional(...) -> User | None:
    ...  # returns None if no/invalid cookie

def get_current_user(user: User | None = Depends(get_current_user_optional)) -> User:
    if user is None:
        raise HTTPException(status_code=401, detail="Not logged in")
    return user
```

`get_current_user` is built *on top of* the optional one. Endpoints then declare their auth requirement by which they inject — `POST /api/shorten` uses the optional version (anonymous shortening still works, but attributes ownership if logged in), while every bookmark/portfolio endpoint uses the strict one. **Auth is declared, not hand-checked**, so it can't be forgotten in a handler body.

---

## 6. Email verification & password reset

### Purpose-scoped tokens

```python
_verify_serializer = URLSafeTimedSerializer(SECRET_KEY, salt="shorty-verify-email")
_reset_serializer  = URLSafeTimedSerializer(SECRET_KEY, salt="shorty-reset-password")

VERIFY_MAX_AGE = 60 * 60 * 24  # 24 hours
RESET_MAX_AGE  = 60 * 60       # 1 hour
```

Same mechanism as the session cookie, but with a **different salt per purpose**. This is the important detail: a verification link and a password-reset link both encode "user 5", so with a shared salt an attacker holding a low-value verify link could replay it as a *password reset*. Distinct salts make the signatures mutually invalid — this was explicitly tested:

```
--cross-token misuse: verify token on reset (should 400)--
{"detail":"Invalid or expired reset link"}
```

Expiry is enforced at read time via `max_age`, so **nothing needs to be stored in the database** — no tokens table, no cleanup job.

*Alternative:* store single-use tokens in a DB table. That buys **one-time use** (our links are replayable until they expire) and server-side revocation, at the cost of a table and expiry sweeping. For a higher-security app, that's the upgrade path.

### Not leaking which emails exist

```python
@router.post("/password/forgot", status_code=202)
def forgot_password(body: ForgotRequest, session: Session = Depends(get_session)):
    user = session.exec(select(User).where(User.email == body.email)).first()
    # only send to real password accounts, but always return 202 (don't leak existence)
    if user and user.password_hash:
        send_password_reset_email(user.email, create_reset_token(user.id))
    return {"ok": True}
```

The response is **identical whether or not the account exists**. Returning 404 for unknown emails would turn this endpoint into an account-enumeration oracle.

Resetting also marks the email verified — clicking a link sent to that address *proves* the user controls it:

```python
user.password_hash = hash_password(body.password)
# resetting via emailed link also proves ownership of the address
user.email_verified = True
```

### Verification is optional by design

Users can log in immediately after signup; the UI shows a dismissible "verify your email" banner. This trades a little strictness for much lower signup friction. *Alternative:* block login until verified — more secure against throwaway signups, but users who never get the email are locked out entirely.

---

## 7. Email delivery (`email_service.py`)

```python
EMAIL_ENABLED = bool(SENDBYTE_API_KEY)
_client = SendByte(SENDBYTE_API_KEY) if EMAIL_ENABLED else None


def send_email(to: str, subject: str, html: str) -> bool:
    if not EMAIL_ENABLED:
        print(f"\n[email disabled — dev fallback]\nTo: {to}\nSubject: {subject}\n{html}\n")
        return True
    try:
        _client.emails.send(from_=EMAIL_FROM, to=to, subject=subject, html=html)
        return True
    except SendByteError as exc:
        print(f"[email error] failed to send to {to}: {exc}")
        return False
```

Two things worth calling out:

**The console fallback.** With no `SENDBYTE_API_KEY` set, emails are printed to the server log instead of sent. The full verification/reset flow stays testable locally with **no API key, no network, and no test inbox** — that's exactly how the token flows were verified end-to-end.

**Failures don't 500.** A send error is logged and returns `False`; the endpoint still returns success. A user shouldn't see a crash because an email provider hiccuped — and on `forgot`, surfacing the failure would also leak whether the address existed.

*Why SendByte:* your call — Nigerian provider, Naira pricing, Africa-hosted delivery.
*Alternatives:* Resend, Postmark, SendGrid, Mailgun (all near-identical REST shapes — the swap is confined to the one `send_email` function), or raw SMTP via `smtplib` (no dependency, but you handle deliverability, retries, and DKIM yourself).

**Not yet verified against the live API** — everything was exercised through the console fallback, so the first real send is worth watching.

---

## 8. Google OAuth (`routers/auth.py`)

```python
GOOGLE_ENABLED = bool(GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET)

oauth = OAuth()
if GOOGLE_ENABLED:
    oauth.register(
        name="google",
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_kwargs={"scope": "openid email profile"},
        ...
    )
```

**Feature-flagged on env vars.** With no credentials the routes 404 and the frontend hides the button (it asks `GET /api/auth/providers` first). The app runs fine without Google configured — no dead UI, no crash on boot.

**`server_metadata_url`** lets Authlib discover Google's endpoints and signing keys automatically, so no hard-coded URLs to rot.

**Account linking** — the tricky case is a user who signed up with a password, then later clicks "Continue with Google" with the same email:

```python
user = session.exec(select(User).where(User.google_sub == sub)).first()
if not user:
    user = session.exec(select(User).where(User.email == email)).first()
    if user:
        user.google_sub = sub  # link google to existing email account
    else:
        user = User(email=email, username=unique_username(session, email.split("@")[0]), google_sub=sub)
```

Look up by `google_sub` → else by email (link the accounts) → else create. Without the middle branch, that user would end up with **two separate accounts** and lose their links.

New Google users need a username, which they never typed, so one is derived from the email and de-duplicated:

```python
def unique_username(session: Session, base: str) -> str:
    candidate = re.sub(r"[^A-Za-z0-9_-]", "", base.lower())[:24] or "user"
    ...
    while session.exec(select(User).where(User.username == name)).first():
        name = f"{candidate}-{pysecrets.token_hex(2)}"
```

*Alternative:* prompt the user to pick a username on first Google login — better UX, but needs an extra onboarding screen and a "profile incomplete" state.

Authlib requires `SessionMiddleware` (in `main.py`) to hold the OAuth `state`/`nonce` between the redirect out and the callback — that's CSRF protection for the OAuth handshake, separate from our own session cookie.

---

## 9. The routers

### Links (`routers/links.py`)

**Code generation** retries on collision:

```python
code = secrets.token_urlsafe(6)[:6]
while session.get(Link, code):
    code = secrets.token_urlsafe(6)[:6]
```

`secrets` (not `random`) because it's a CSPRNG — predictable short codes would let people enumerate others' links.
*Alternative:* encode an auto-increment ID in base62 — collision-free by construction and denser, but the codes become **guessable and sequential**, exposing how many links exist.

**Expiry is computed, not stored as a flag:**

```python
def is_expired(link: Link) -> bool:
    if link.expires_at is None:
        return False
    expires_at = link.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    return expires_at <= datetime.now(timezone.utc)
```

The `tzinfo is None` branch matters: **SQLite has no native datetime type** and returns naive datetimes, so comparing a stored value against a timezone-aware `now()` would raise `TypeError`. Everything is stored as UTC, so re-attaching UTC is correct.

*Why computed:* no background job needed. *Alternative:* a scheduled sweep that deletes expired rows — keeps the table small, but adds a scheduler and destroys history.

Expired links return **410 Gone**, not 404 — semantically "this existed and is deliberately gone", which is more useful to the visitor than "never existed".

**QR codes are generated per request**, never stored:

```python
buf = io.BytesIO()
segno.make(full_url, error="m").save(buf, kind="svg", scale=4)
return Response(content=buf.getvalue(), media_type="image/svg+xml")
```

A QR is a pure function of the URL, so caching it would be storage for no benefit. **SVG**, not PNG: it's a few hundred bytes, scales to any size, and needs no image library.

### Bookmarks (`routers/bookmarks.py`) — a routing gotcha

```python
# ---------- sections (declared before /{bookmark_id} routes) ----------
@router.get("/sections")
...
@router.delete("/{bookmark_id}", status_code=204)
```

FastAPI matches routes **in declaration order**. If `/{bookmark_id}` came first, a request to `/api/bookmarks/sections` would match it and try to parse `"sections"` as an `int`, returning a confusing 422. **Static segments must be declared before dynamic ones.**

**Deleting a section keeps its bookmarks** (your explicit choice):

```python
# keep the bookmarks: move them to Uncategorized (section_id -> None)
orphans = session.exec(
    select(Bookmark).where(Bookmark.user_id == user.id, Bookmark.section_id == section_id)
).all()
for b in orphans:
    b.section_id = None
    session.add(b)
session.delete(section)
```

Done in application code rather than via `ON DELETE SET NULL` at the DB level, because **SQLite doesn't enforce foreign keys by default** — relying on the constraint would silently not work.

**Ownership is checked on every nested resource:**

```python
def owned_section(session: Session, user: User, section_id: int) -> BookmarkSection:
    section = session.get(BookmarkSection, section_id)
    if not section or section.user_id != user.id:
        raise HTTPException(status_code=404, detail="Section not found")
    return section
```

Note it returns **404, not 403**, for someone else's section — a 403 would confirm the ID exists. This helper is also called when *creating* a bookmark with a `section_id`, so you can't file a bookmark into a stranger's section.

### Portfolio (`routers/portfolio.py`)

Split into `/me` endpoints (authenticated, full edit) and a public `GET /api/portfolio/{username}` (no auth, read-only). The public route returns only what's meant to be public — no email, no ID:

```python
@router.get("/{username}")
def public_portfolio(username: str, session: Session = Depends(get_session)):
    user = session.exec(select(User).where(User.username == username.lower())).first()
```

Work types are validated against a whitelist, so the frontend can safely branch on `type` when rendering embeds:

```python
WORK_TYPES = {"link", "image", "video", "youtube"}

@field_validator("type")
def validate_type(cls, v: str) -> str:
    if v not in WORK_TYPES:
        raise ValueError(f"type must be one of: {', '.join(sorted(WORK_TYPES))}")
```

Contact slots are written positionally, with blank slots cleared:

```python
slots = (body.contacts + [ContactIn(), ContactIn(), ContactIn()])[:3]
for i, contact in enumerate(slots, start=1):
    label = (contact.label or "").strip() or None
    url = (contact.url or "").strip() or None
    setattr(profile, f"contact{i}_label", label if url else None)
    setattr(profile, f"contact{i}_url", url if label else None)
```

Padding to three then truncating means the client can send 0–3 contacts and the extras are always cleared — a half-filled row (label with no URL) is discarded rather than half-saved.

---

## 10. Serving the SPA (`main.py`)

```python
@app.get("/login")
@app.get("/forgot")
@app.get("/reset")
@app.get("/verify")
def spa_page():
    return FileResponse("static/index.html")


@app.get("/u/{username}")
def portfolio_page(username: str):
    return FileResponse("static/index.html")


app.mount("/", StaticFiles(directory="static", html=True), name="static")
```

Two things that are easy to get wrong:

**The static mount must come last.** `app.mount("/")` catches everything under `/`, so any route declared *after* it would be unreachable. All API routers and page routes are registered above it.

**SPA fallbacks are required for deep links.** React Router handles `/login` in the browser, but if someone *pastes* that URL the request hits the server first — with no matching route it would 404. These handlers return the same `index.html`, and the router then renders the right page client-side. `/u/{username}` matters most: those are the links users share, and the token links in emails (`/verify?token=…`, `/reset?token=…`) are always opened cold from an email client.

**Frontend is served same-origin.** Vite builds into `backend/static/`, so the API and the app share an origin — which means **no CORS configuration and cookies "just work"**.
*Alternative:* host the frontend separately (Vercel/Netlify) and point it at the API. Better CDN edge caching, but then you need `CORSMiddleware`, `SameSite=None; Secure` cookies, and a configurable API base URL. Same-origin was chosen for simplicity; in dev, Vite proxies `/api` and `/r` to the backend so the same assumption holds.

---

## 11. Known limitations & the upgrade path

| Limitation | Impact | Fix |
|---|---|---|
| ~~**SQLite on ephemeral disk**~~ | **Fixed.** Set `DATABASE_URL` to a managed Postgres URL and accounts, links and bookmarks survive redeploys. Left on SQLite, data still resets on every deploy — so this is now a configuration step, not a code limitation | — |
| **Additive-only migrations** | Can't rename/drop columns or backfill | Adopt **Alembic** |
| **No rate limiting** | Nothing stops bulk link creation, signup spam, or password-reset flooding | `slowapi` middleware on `/api/shorten`, `/signup`, `/password/forgot` |
| **Open redirect** | Any shortener can be used to disguise phishing links | Inherent to the category; mitigations are domain blocklists / Safe Browsing lookups |
| **Tokens are replayable until expiry** | A leaked reset link works more than once within the hour | Store single-use tokens server-side |
| **Emails not tested against live SendByte** | First production send is unproven | Send one with a `sk_test_` sandbox key |
| ~~**`SECRET_KEY` has a dev default**~~ | **Fixed.** The app now refuses to boot if `SECRET_KEY` is unset while `APP_BASE_URL` points at a non-local host, and warns in dev | — |

---

## 12. Frontend, in brief

- **React + Vite**, plain JSX, `react-router-dom`. Builds to `backend/static/` via `build.outDir`; dev server proxies `/api` and `/r` to `localhost:8000`.
- **Auth state** lives in one context (`useAuth.jsx`) that fetches `/api/auth/me` once and shares `user`/`refresh`/`logout` — so components never each re-fetch the session.
- **One `api()` helper** wraps `fetch`, sets JSON headers, handles `204 No Content`, and returns `{ ok, data }` — every call site handles errors the same way.
- **Design system in CSS variables** (`index.css`) from the Claude Design spec — warm near-black palette, Instrument Serif / DM Sans / JetBrains Mono, tokenized radii and focus rings.
- **Responsive**: the same data renders as a **table on desktop and cards on mobile** (CSS-toggled, no JS resize listeners); the nav collapses into a hamburger below 620px.

---

## 13. Local development

```bash
# backend
cd backend && uv sync && uv run uvicorn main:app --reload

# frontend (hot reload, separate terminal)
cd frontend && npm run dev      # http://localhost:5173

# production-style build
cd frontend && npm run build    # → backend/static/
```

API docs are always at `/docs`. With no `SENDBYTE_API_KEY`, verification and reset emails print to the backend console — copy the link from there to test the flows.
