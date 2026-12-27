"""Shared fixtures: no developer settings, a temporary database and no network."""

import os

import pytest

# app.main loads .env on import; variables that already exist win, even when empty.
os.environ["MASSIVE_API_KEY"] = ""
os.environ["OPENROUTER_API_KEY"] = ""
os.environ["LLM_MOCK"] = "true"
os.environ["STATIC_DIR"] = "/nonexistent"


@pytest.fixture(autouse=True)
def temp_db_path(tmp_path, monkeypatch):
    """Keep every test away from the real database."""
    monkeypatch.setenv("DB_PATH", str(tmp_path / "test.db"))


@pytest.fixture
def database(temp_db_path):
    """A freshly seeded database."""
    from db import init_db

    init_db()


@pytest.fixture
def cache():
    """A cache with one priced ticker."""
    from app.market import PriceCache

    cache = PriceCache()
    cache.update("AAPL", 100.0)
    return cache


@pytest.fixture
async def source(cache):
    """A simulator that tracks AAPL at $100 and never ticks during a test."""
    from app.market.simulator import SimulatorDataSource

    source = SimulatorDataSource(cache, update_interval=60)
    await source.start(["AAPL"])
    cache.update("AAPL", 100.0)
    yield source
    await source.stop()
