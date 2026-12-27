import asyncio

import numpy as np
import pytest

from app.market import PriceCache
from app.market.seed_prices import SEED_PRICES
from app.market.simulator import GBMSimulator, SimulatorDataSource


def test_starts_at_seed_prices_and_steps_all_default_tickers():
    sim = GBMSimulator(list(SEED_PRICES))
    assert {t: sim.get_price(t) for t in SEED_PRICES} == SEED_PRICES
    assert set(sim.step()) == set(SEED_PRICES)


def test_prices_stay_positive_and_move():
    sim = GBMSimulator(["TSLA"], event_probability=0.1)
    prices = [sim.step()["TSLA"] for _ in range(2000)]
    assert min(prices) > 0
    assert len(set(prices)) > 1


def test_log_returns_match_volatility():
    """Over many steps the log returns have standard deviation sigma * sqrt(dt)."""
    np.random.seed(1)
    sim = GBMSimulator(["AAPL"], dt=1 / 252, event_probability=0)
    prices = [sim.get_price("AAPL")]
    for _ in range(5000):
        sim.step()
        prices.append(sim.get_price("AAPL"))
    assert np.diff(np.log(prices)).std() == pytest.approx(0.22 * (1 / 252) ** 0.5, rel=0.05)


def test_tech_stocks_are_correlated():
    np.random.seed(1)
    sim = GBMSimulator(["AAPL", "MSFT"], dt=1 / 252, event_probability=0)
    history = []
    for _ in range(5000):
        sim.step()
        history.append([sim.get_price("AAPL"), sim.get_price("MSFT")])
    returns = np.diff(np.log(history), axis=0)
    assert np.corrcoef(returns.T)[0, 1] == pytest.approx(0.6, abs=0.05)


def test_unknown_ticker_gets_a_stable_seed_price():
    price = GBMSimulator(["ZZZZ"]).get_price("ZZZZ")
    assert 50 <= price <= 300
    assert GBMSimulator(["ZZZZ"]).get_price("ZZZZ") == price


def test_add_and_remove_are_idempotent():
    sim = GBMSimulator(["AAPL"])
    sim.add_ticker("V")
    sim.add_ticker("V")
    assert sim.get_tickers() == ["AAPL", "V"]
    sim.remove_ticker("V")
    sim.remove_ticker("V")
    assert sim.get_tickers() == ["AAPL"]


def test_no_tickers():
    assert GBMSimulator([]).step() == {}


async def test_source_seeds_the_cache_then_updates_it():
    cache = PriceCache()
    source = SimulatorDataSource(cache, update_interval=0.01)
    await source.start(["AAPL", "V"])
    assert cache.get_prices() == {"AAPL": 190, "V": 280}
    seeded = cache.version
    await asyncio.sleep(0.05)
    await source.stop()
    assert cache.version > seeded
    assert cache.get("AAPL").reference_price == 190


async def test_source_add_and_remove(source, cache):
    await source.add_ticker("ZZZZ")
    assert cache.get_price("ZZZZ") > 0
    await source.remove_ticker("ZZZZ")
    assert "ZZZZ" not in cache
    assert source.get_tickers() == ["AAPL"]


async def test_adding_a_tracked_ticker_changes_nothing(source, cache):
    before = cache.get("AAPL")
    await source.add_ticker("AAPL")
    assert cache.get("AAPL") is before


async def test_stop_twice(source):
    await source.stop()
    await source.stop()
