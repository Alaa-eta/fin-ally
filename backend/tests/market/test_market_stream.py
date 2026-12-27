import asyncio
import json

import httpx
import pytest
from fastapi import FastAPI

from app.market import create_stream_router
from app.market.stream import generate_events


async def test_events_follow_cache_changes(cache):
    events = generate_events(cache, asyncio.Event(), interval=0.001)
    assert (await anext(events)).retry == 1000
    assert (await anext(events)).data["AAPL"]["price"] == 100
    cache.update("AAPL", 101)
    cache.update("V", 280)
    data = (await anext(events)).data
    assert data["AAPL"] == cache.get("AAPL").to_dict()
    assert set(data) == {"AAPL", "V"}


async def test_nothing_is_sent_without_a_change(cache):
    events = generate_events(cache, asyncio.Event(), interval=0.001)
    await anext(events)
    await anext(events)
    with pytest.raises(TimeoutError):
        await asyncio.wait_for(anext(events), 0.03)


async def test_shutdown_ends_the_stream(cache):
    shutdown = asyncio.Event()
    events = generate_events(cache, shutdown, interval=0.001)
    await anext(events)
    await anext(events)
    shutdown.set()
    assert [event async for event in events] == []


async def test_endpoint_wire_format(cache):
    shutdown = asyncio.Event()
    app = FastAPI()
    app.include_router(create_stream_router(cache, shutdown))
    asyncio.get_running_loop().call_later(0.05, shutdown.set)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/api/stream/prices")
    assert response.headers["content-type"].startswith("text/event-stream")
    retry, data = response.text.strip().split("\n\n")
    assert retry == "retry: 1000"
    assert json.loads(data.removeprefix("data: ")) == {"AAPL": cache.get("AAPL").to_dict()}
