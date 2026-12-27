"""FastAPI application: API routes, SSE stream, static frontend and background tasks."""

import asyncio
import logging
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.staticfiles import StaticFiles

from app import errors
from app.market import PriceCache, create_market_data_source, create_stream_router
from app.portfolio import build_portfolio
from app.routes import chat, health, portfolio, watchlist
from app.shutdown import signal_shutdown
from app.watchlist import tracked_tickers
from db import init_db, record_snapshot

BACKEND_DIR = Path(__file__).resolve().parent.parent
SNAPSHOT_INTERVAL = 30.0

load_dotenv(BACKEND_DIR.parent / ".env")
logging.basicConfig(level=logging.INFO)


async def record_snapshots(cache: PriceCache, interval: float = SNAPSHOT_INTERVAL) -> None:
    """Record the portfolio value now and then on every interval."""
    while True:
        record_snapshot(build_portfolio(cache)["total_value"])
        await asyncio.sleep(interval)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Prepare the database and run the market data and snapshot tasks."""
    init_db()
    cache = app.state.price_cache
    source = app.state.market_source = create_market_data_source(cache)
    await source.start(tracked_tickers())
    snapshots = asyncio.create_task(record_snapshots(cache), name="portfolio-snapshots")
    with signal_shutdown(app.state.shutdown):
        yield
    snapshots.cancel()
    await source.stop()


def create_app() -> FastAPI:
    """Build the application. The catch-all routes come last: unknown API paths, then static files."""
    app = FastAPI(title="FinAlly", lifespan=lifespan)
    app.add_exception_handler(RequestValidationError, errors.validation_error)
    app.state.price_cache = PriceCache()
    app.state.shutdown = asyncio.Event()

    app.include_router(create_stream_router(app.state.price_cache, app.state.shutdown))
    for module in (health, portfolio, watchlist, chat, errors):
        app.include_router(module.router)

    static_dir = Path(os.environ.get("STATIC_DIR") or BACKEND_DIR / "static")
    if static_dir.is_dir():
        app.mount("/", StaticFiles(directory=static_dir, html=True), name="frontend")
    return app


app = create_app()
