import pytest

from app.trading import trade
from app.watchlist import (
    add_ticker,
    list_watchlist,
    normalize_ticker,
    remove_ticker,
    tracked_tickers,
)
from db import get_watchlist

pytestmark = pytest.mark.usefixtures("database")


def test_normalize():
    assert normalize_ticker(" pypl\n") == "PYPL"


@pytest.mark.parametrize("ticker", ["", "TOOLONG", "BRK.B", "A1", "A B"])
def test_invalid_ticker(ticker):
    with pytest.raises(ValueError, match="Invalid ticker"):
        normalize_ticker(ticker)


async def test_add_tracks_the_ticker(cache, source):
    assert await add_ticker(source, "pypl") == "PYPL"
    assert get_watchlist()[-1] == "PYPL"
    assert cache.get_price("PYPL") > 0
    with pytest.raises(ValueError, match="PYPL is already watched"):
        await add_ticker(source, "PYPL")


async def test_remove_stops_tracking(cache, source):
    assert await remove_ticker(source, "aapl") == "AAPL"
    assert "AAPL" not in get_watchlist()
    assert "AAPL" not in cache
    with pytest.raises(ValueError, match="AAPL is not watched"):
        await remove_ticker(source, "AAPL")


async def test_removing_a_held_ticker_keeps_its_price(cache, source):
    await trade(cache, source, "AAPL", "buy", 1)
    await remove_ticker(source, "AAPL")
    assert "AAPL" in cache
    assert tracked_tickers()[-1] == "AAPL"


def test_list_shows_nulls_before_the_first_price(cache):
    items = list_watchlist(cache)
    assert items[0] == cache.get("AAPL").to_dict()
    assert set(items[1]) == set(items[0])
    assert items[1]["ticker"] == "GOOGL"
    assert items[1]["price"] is None
    assert items[1]["direction"] == "flat"
