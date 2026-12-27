import math

import pytest

from app.trading import trade
from app.watchlist import remove_ticker
from db import TradeError, get_cash, get_positions, get_snapshots

pytestmark = pytest.mark.usefixtures("database")


async def test_buy_fills_at_the_cached_price(cache, source):
    executed = await trade(cache, source, " aapl ", "buy", 10)
    assert (executed.ticker, executed.side, executed.quantity, executed.price) == (
        "AAPL",
        "buy",
        10,
        100,
    )
    assert get_cash() == 9000
    assert len(get_snapshots()) == 1


async def test_sell_at_a_loss(cache, source):
    await trade(cache, source, "AAPL", "buy", 10)
    cache.update("AAPL", 90)
    await trade(cache, source, "AAPL", "sell", 4)
    assert get_cash() == 9360
    assert get_positions()[0].quantity == 6


@pytest.mark.parametrize("quantity", [0, -1, 1e-7, math.nan, math.inf])
async def test_invalid_quantity(cache, source, quantity):
    with pytest.raises(TradeError, match="Quantity"):
        await trade(cache, source, "AAPL", "buy", quantity)


async def test_quantity_is_rounded(cache, source):
    assert (await trade(cache, source, "AAPL", "buy", 0.12345678)).quantity == 0.123457


async def test_rejections(cache, source):
    with pytest.raises(TradeError, match="No price available for ZZZZ"):
        await trade(cache, source, "ZZZZ", "buy", 1)
    with pytest.raises(TradeError, match="Insufficient cash"):
        await trade(cache, source, "AAPL", "buy", 101)
    with pytest.raises(TradeError, match="Insufficient shares"):
        await trade(cache, source, "AAPL", "sell", 1)
    assert get_cash() == 10000


async def test_unwatched_ticker_is_priced_until_the_last_share_is_sold(cache, source):
    await trade(cache, source, "AAPL", "buy", 2)
    await remove_ticker(source, "AAPL")
    await trade(cache, source, "AAPL", "sell", 1)
    assert "AAPL" in cache
    await trade(cache, source, "AAPL", "sell", 1)
    assert "AAPL" not in cache
    assert source.get_tickers() == []


async def test_watched_ticker_stays_priced_after_selling(cache, source):
    await trade(cache, source, "AAPL", "buy", 1)
    await trade(cache, source, "AAPL", "sell", 1)
    assert "AAPL" in cache
