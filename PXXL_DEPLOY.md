# Deploying Stashly on Pxxl

Stashly is a monorepo: the React frontend (`frontend/`) compiles into `backend/static/`, and the
FastAPI backend serves both the API and that compiled SPA from a single origin.

Building it would need **Node and Python in the same service**. Pxxl gives each service one
runtime, and Dockerfile deploys (which would solve it) need a paid plan — so on the free tier
**`backend/static/` is committed to the repo** and the host only runs Python.

> Consequence: the committed build can go stale. **Rebuild and commit `backend/static/` after any
> frontend change** — see the warning in §1.

---

## 1. Create the service (free tier — no Node, no Docker)

Pxxl gives each service one runtime, and its Python builder has **no `npm`**:

```
sh: npm: not found
Build failed after 1.9s (exit code 127)
```

Docker would solve it, but **Dockerfile deploys require a paid Pxxl plan**. So on the free tier the
compiled frontend is **committed to the repo** (`backend/static/`) and the host only runs Python.

| Setting | Value |
|---|---|
| Deploy source | GitHub repo, **Python** |
| Base directory | repo root |
| Build command | `pip install -r requirements.txt` |
| Start command | `cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT` |
| Port | `3000` (the app honours `$PORT`, falling back to 3000) |

`--host 0.0.0.0` and `--port $PORT` are both mandatory: binding `127.0.0.1`, or a fixed port, makes
the container unreachable.

> ### ⚠️ The one rule this creates
> `backend/static/` is a build artifact in git. **After any frontend change you must rebuild and
> commit it**, or the deploy serves a stale UI:
> ```bash
> cd frontend && npm run build
> git add backend/static && git commit -m "rebuild frontend"
> ```
> `.gitattributes` marks those files `-text` so Git never rewrites their line endings.

### If you later move to a paid plan (or another host)

The repo keeps a multi-stage [`Dockerfile`](Dockerfile) that builds the frontend with Node and
serves it with Python in one service — tested locally end to end. Then you can re-ignore
`backend/static/` and stop committing build output. Choose **Dockerfile** as the deploy source
("You want Pxxl to build your Dockerfile"); build/start commands are then ignored.

Render's buildpacks can also run `npm`, which is what `render.yaml` assumes:

```
build: pip install -r backend/requirements.txt && cd frontend && npm ci && npm run build
start: cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT
```

---

## 2. Environment variables

| Variable | Required | Value |
|---|---|---|
| `SECRET_KEY` | **yes** | Generate: `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `APP_BASE_URL` | **yes** | Your live URL, e.g. `https://stashly.ng` — no trailing slash |
| `SENDBYTE_API_KEY` | optional | SendByte key (`sk_test_…` / `sk_live_…`). Unset = emails print to the server log |
| `EMAIL_FROM` | optional | `Stashly <noreply@yourdomain>` (domain must be verified in SendByte for live keys) |
| `GOOGLE_CLIENT_ID` | optional | Enables "Continue with Google" (needs the secret too) |
| `GOOGLE_CLIENT_SECRET` | optional | " |
| `DATABASE_URL` | optional | Defaults to SQLite. Postgres: `postgresql+psycopg://user:pass@host:5432/dbname` |

Never commit a `.env` — the host's env vars take precedence over it anyway. See `.env.example`.

**`SECRET_KEY` is enforced:** the app refuses to boot if it's unset while `APP_BASE_URL` points at
a non-local host, rather than silently running with a forgeable dev key.

Since the domain already lives on Pxxl, set `APP_BASE_URL` to the final domain on the **first**
deploy — email verification and password-reset links will then be correct immediately.

---

## 3. Custom domain + Google OAuth

1. Attach the domain in Pxxl and let it issue HTTPS.
2. Set `APP_BASE_URL` to that domain (redeploy if you change it).
3. If using Google sign-in, add this to **Authorized redirect URIs** in Google Cloud Console:
   ```
   https://yourdomain/api/auth/google/callback
   ```

---

## 4. Post-deploy checks

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://yourdomain/          # 200, landing page
curl -s -o /dev/null -w "%{http_code}\n" https://yourdomain/login     # 200, SPA fallback
curl -s https://yourdomain/api/auth/providers                         # {"google":false} or true
```
Then in a browser: sign up, shorten a link, open its QR, visit `/u/<your-username>`.

With no `SENDBYTE_API_KEY`, the verification email is printed to the **service logs** — grab the
link from there to test the flow before wiring up real email.

---

## 5. Troubleshooting

| Symptom in the log | Cause | Fix |
|---|---|---|
| `project creation failed: language required` | No language manifest at the repo root (everything is under `backend/`/`frontend/`) | Root `requirements.txt` + `Procfile` are committed for this. Pull latest; if asked, pick **Python** |
| `npm: not found` / `node: not found` (exit 127) | **Confirmed on Pxxl** - its Python builder has no Node | Don't run `npm` in the build. The compiled frontend is committed; build command is just `pip install -r requirements.txt` |
| `RuntimeError: Directory 'static' does not exist` | `backend/static/` missing from the repo | It is committed now - check it wasn't re-ignored, rebuild and commit it |
| `ModuleNotFoundError: No module named 'config'` (or `email_service`) | A needed file wasn't committed | `git status`, commit the untracked file, push |
| `RuntimeError: SECRET_KEY is not set, but APP_BASE_URL looks like a live deployment` | Working as designed | Set `SECRET_KEY` |
| `No such file or directory: backend/requirements.txt` | Build ran from the wrong directory | Build must run from the repo root |
| Builds fine, then 502 / timeout | Not bound to `0.0.0.0:$PORT` | Use the start command exactly as above |
| Emails never arrive | `SENDBYTE_API_KEY` unset | Expected — they're in the logs. Set the key to send for real |
| Users/links vanish after a deploy | SQLite on an ephemeral filesystem | Expected — attach a volume or move to Postgres (§6) |

### Other hosts

- **Render** — buildpacks there can run `npm`, so it can build the frontend itself; `render.yaml`
  is committed and configured for that.
- **Any Docker host** — the committed [`Dockerfile`](Dockerfile) builds the frontend with Node and
  serves it with Python in one image (verified locally end to end).

In both cases you could stop committing `backend/static/` and re-add it to `.gitignore`.

---

## 6. Known limitation: data persistence

The default SQLite database lives at `backend/shorty.db` on the container filesystem, which most
platforms wipe on every redeploy. **Accounts, links and bookmarks will reset.**

Fine for a first deploy. To make it durable, attach a persistent volume, or provision managed
Postgres and set `DATABASE_URL` — that's config-only, no code change, because the database URL is
read from the environment in `backend/config.py`. Postgres also needs the `psycopg` driver added.
