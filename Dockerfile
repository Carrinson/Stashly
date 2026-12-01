# Stashly - single-service image.
#
# Pxxl (and most buildpack platforms) give a service exactly one runtime, but this
# repo needs Node to build the React frontend AND Python to run FastAPI. A
# multi-stage Docker build gives us both, and keeps everything on one domain so
# short links (/r/<code>) and the app share an origin.

# ---------- stage 1: build the frontend ----------
FROM node:22-alpine AS frontend

WORKDIR /app

# install deps first so this layer caches unless the lockfile changes
COPY frontend/package.json frontend/package-lock.json ./frontend/
RUN cd frontend && npm ci

# vite.config.js has outDir "../backend/static", so this writes to /app/backend/static
COPY frontend/ ./frontend/
RUN cd frontend && npm run build


# ---------- stage 2: runtime ----------
FROM python:3.13-slim AS runtime

# unbuffered so uvicorn logs (and the email console fallback) reach the platform live
ENV PORT=3000 \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install -r backend/requirements.txt

COPY backend/ ./backend/

# the compiled SPA; main.py mounts StaticFiles(directory="static") relative to backend/
COPY --from=frontend /app/backend/static ./backend/static

WORKDIR /app/backend

EXPOSE 3000

# shell form so ${PORT} (set by the platform) is expanded at runtime
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-3000}"]
