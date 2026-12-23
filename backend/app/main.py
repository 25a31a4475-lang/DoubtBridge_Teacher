import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.config import settings
from app.database import SessionLocal, engine
from app.routers import auth, doubts, notifications, sessions, subjects, teacher, uploads
from app.session_service import sync_session_statuses_and_reminders

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger(__name__)


async def _reminder_loop():
    """Periodically update live session statuses and generate 24h / 1h / 10m IST reminders."""
    while True:
        try:
            db = SessionLocal()
            try:
                sync_session_statuses_and_reminders(db)
            finally:
                db.close()
        except Exception as exc:
            logger.debug("Reminder loop skipped iteration: %s", exc)
        await asyncio.sleep(60)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    task = asyncio.create_task(_reminder_loop())
    logger.info("Doubt Bridge API started (timezone=%s)", settings.app_timezone)
    yield
    task.cancel()


app = FastAPI(
    title="Doubt Bridge API",
    description="AI-Powered Student Doubt Clarifier and Smart Live Doubt Session Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(subjects.router)
app.include_router(doubts.router)
app.include_router(teacher.router)
app.include_router(sessions.router)
app.include_router(notifications.router)
app.include_router(uploads.router)


@app.get("/api/health")
def health_check():
    db_ok = False
    db_error = None
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
            db_ok = True
    except Exception as exc:
        db_error = str(exc)

    return {
        "status": "ok" if db_ok else "degraded",
        "app": "Doubt Bridge",
        "timezone": settings.app_timezone,
        "database_connected": db_ok,
        "database_error": db_error,
    }
