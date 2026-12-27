"""Fixtures: a temporary database, live prices and an app with only the chat routes."""

from types import SimpleNamespace

import httpx
import litellm
import pytest
from fastapi import FastAPI

from app.market import PriceCache
from app.routes.chat import router
from db import init_db


class StubSource:
    """Market source that prices any added ticker at 50."""

    def __init__(self, cache: PriceCache) -> None:
        self.cache = cache

    async def add_ticker(self, ticker: str) -> None:
        self.cache.update(ticker, 50.0)

    async def remove_ticker(self, ticker: str) -> None:
        self.cache.remove(ticker)


@pytest.fixture(autouse=True)
def environment(monkeypatch, tmp_path):
    """Isolate every test from the developer's .env and database."""
    monkeypatch.setenv("DB_PATH", str(tmp_path / "test.db"))
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    monkeypatch.delenv("LLM_MOCK", raising=False)
    init_db()


@pytest.fixture
def cache() -> PriceCache:
    cache = PriceCache()
    cache.update("AAPL", 100.0)
    return cache


@pytest.fixture
def source(cache) -> StubSource:
    return StubSource(cache)


@pytest.fixture
async def client(cache, source):
    app = FastAPI()
    app.include_router(router)
    app.state.price_cache = cache
    app.state.market_source = source
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        yield client


@pytest.fixture
def fake_llm(monkeypatch):
    """Replace the LiteLLM call. Set `content` or `error`; read `calls`."""
    fake = SimpleNamespace(content='{"message": "Hello"}', error=None, calls=[])

    async def acompletion(**kwargs):
        fake.calls.append(kwargs)
        if fake.error:
            raise fake.error
        message = SimpleNamespace(content=fake.content)
        return SimpleNamespace(choices=[SimpleNamespace(message=message)])

    monkeypatch.setattr(litellm, "acompletion", acompletion)
    return fake
