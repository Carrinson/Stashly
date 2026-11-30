from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.sessions import SessionMiddleware

from db import init_db
from routers import auth, bookmarks, links, portfolio
from security import SECRET_KEY


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="Stashly", lifespan=lifespan)

# SessionMiddleware is required by authlib for the OAuth state/nonce dance
app.add_middleware(SessionMiddleware, secret_key=SECRET_KEY)

app.include_router(auth.router)
app.include_router(links.router)
app.include_router(bookmarks.router)
app.include_router(portfolio.router)


# SPA fallbacks — client-side routes served by the React app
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
