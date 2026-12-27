"""Trade execution, shared by the REST routes and the AI chat."""

import math

from app.market import MarketDataSource, PriceCache
from app.watchlist import untrack_if_unused
from db import Trade, TradeError, execute_trade


async def trade(
    cache: PriceCache, source: MarketDataSource, ticker: str, side: str, quantity: float
) -> Trade:
    """Fill a market order at the cached price. Raises TradeError if it is rejected."""
    ticker = ticker.strip().upper()
    if not math.isfinite(quantity) or round(quantity, 6) <= 0:
        raise TradeError("Quantity must be a number greater than 0")
    price = cache.get_price(ticker)
    if price is None:
        raise TradeError(f"No price available for {ticker[:20]}")

    executed = execute_trade(ticker, side, round(quantity, 6), price, cache.get_prices())
    await untrack_if_unused(source, ticker)
    return executed
