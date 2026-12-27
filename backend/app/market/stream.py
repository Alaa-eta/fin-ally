"""SSE endpoint for live prices."""

import asyncio
from collections.abc import AsyncGenerator

from fastapi import APIRouter
from fastapi.sse import EventSourceResponse, ServerSentEvent

from .cache import PriceCache

RETRY_MS = 1000


def create_stream_router(price_cache: PriceCache, shutdown: asyncio.Event) -> APIRouter:
    """Create the streaming router. Open streams end once `shutdown` is set."""
    router = APIRouter(prefix="/api/stream", tags=["streaming"])

    @router.get("/prices", response_class=EventSourceResponse)
    async def stream_prices() -> AsyncGenerator[ServerSentEvent, None]:
        """Stream all tracked prices, about every 500ms while they change."""
        async for event in generate_events(price_cache, shutdown):
            yield event

    return router


async def generate_events(
    price_cache: PriceCache, shutdown: asyncio.Event, interval: float = 0.5
) -> AsyncGenerator[ServerSentEvent, None]:
    """Yield one event with every price each time the cache has changed."""
    yield ServerSentEvent(retry=RETRY_MS)
    last_version = None
    while not shutdown.is_set():
        version = price_cache.version
        if version != last_version:
            last_version = version
            prices = price_cache.get_all()
            yield ServerSentEvent(data={t: update.to_dict() for t, update in prices.items()})
        await asyncio.sleep(interval)
