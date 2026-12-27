"""Watchlist service, shared by the REST routes and the AI chat."""

import re

from app.market import MarketDataSource, PriceCache
from db import add_to_watchlist, get_positions, get_watchlist, remove_from_watchlist

TICKER_PATTERN = re.compile(r"[A-Z]{1,5}")


class AlreadyWatchedError(ValueError):
    """The ticker is already on the watchlist."""


class NotWatchedError(ValueError):
    """The ticker is not on the watchlist."""


def normalize_ticker(ticker: str) -> str:
    """Trim and uppercase a ticker; raise ValueError if it is not 1-5 letters."""
    symbol = ticker.strip().upper()
    if not TICKER_PATTERN.fullmatch(symbol):
        raise ValueError(f"Invalid ticker '{symbol[:20]}': use 1 to 5 letters")
    return symbol


def tracked_tickers() -> list[str]:
    """Tickers that need prices: the watchlist, then held tickers that are not watched."""
    return list(dict.fromkeys(get_watchlist() + [p.ticker for p in get_positions()]))


async def add_ticker(source: MarketDataSource, ticker: str) -> str:
    """Watch a ticker and start pricing it. Returns the normalized ticker."""
    ticker = normalize_ticker(ticker)
    if not add_to_watchlist(ticker):
        raise AlreadyWatchedError(f"{ticker} is already watched")
    await source.add_ticker(ticker)
    return ticker


async def remove_ticker(source: MarketDataSource, ticker: str) -> str:
    """Stop watching a ticker; it keeps its price while held. Returns the normalized ticker."""
    ticker = normalize_ticker(ticker)
    if not remove_from_watchlist(ticker):
        raise NotWatchedError(f"{ticker} is not watched")
    await untrack_if_unused(source, ticker)
    return ticker


async def untrack_if_unused(source: MarketDataSource, ticker: str) -> None:
    """Stop pricing a ticker that is neither watched nor held."""
    if ticker not in tracked_tickers():
        await source.remove_ticker(ticker)


def list_watchlist(cache: PriceCache) -> list[dict]:
    """Watched tickers with their latest prices, in the order added."""
    return [_price_item(cache, ticker) for ticker in get_watchlist()]


def _price_item(cache: PriceCache, ticker: str) -> dict:
    update = cache.get(ticker)
    if update:
        return update.to_dict()
    return {
        "ticker": ticker,
        "price": None,
        "previous_price": None,
        "reference_price": None,
        "timestamp": None,
        "change": None,
        "change_percent": None,
        "day_change_percent": None,
        "direction": "flat",
    }
