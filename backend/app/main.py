from contextlib import asynccontextmanager

from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select

from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.models import User
from app.routers import (
    accounts,
    analytics,
    auth,
    budgets,
    categories,
    ingest,
    transactions,
)
from app.services.market_sync import sync_user_holding_prices

settings = get_settings()
scheduler = BackgroundScheduler(timezone="Asia/Seoul")


def scheduled_market_sync() -> None:
    db = SessionLocal()
    try:
        user_ids = list(db.scalars(select(User.id)).all())
        for uid in user_ids:
            sync_user_holding_prices(db, uid)
    except Exception:
        pass
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    if settings.enable_scheduler and not scheduler.running:
        # Daily market close sync (KST 16:00 & 06:30 after US close)
        scheduler.add_job(scheduled_market_sync, "cron", hour="6,16", minute=30, id="market_sync", replace_existing=True)
        scheduler.start()
    yield
    if scheduler.running:
        scheduler.shutdown(wait=False)


app = FastAPI(title=settings.app_name, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["system"])
def health() -> dict[str, str]:
    return {"status": "ok"}


API_PREFIX = "/api/v1"
app.include_router(auth.router, prefix=API_PREFIX)
app.include_router(accounts.router, prefix=API_PREFIX)
app.include_router(categories.router, prefix=API_PREFIX)
app.include_router(transactions.router, prefix=API_PREFIX)
app.include_router(budgets.router, prefix=API_PREFIX)
app.include_router(analytics.router, prefix=API_PREFIX)
app.include_router(ingest.router, prefix=API_PREFIX)
