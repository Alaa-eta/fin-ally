"""Executes the actions the LLM asked for and reports each result."""

from app.llm.schema import LLMResponse, TradeAction, WatchlistAction
from app.market import MarketDataSource, PriceCache
from app.trading import trade
from app.watchlist import add_ticker, remove_ticker


async def _change_watchlist(source: MarketDataSource, change: WatchlistAction) -> dict:
    """Apply one watchlist change."""
    result = {"ticker": change.ticker.strip().upper(), "action": change.action}
    apply = add_ticker if change.action == "add" else remove_ticker
    try:
        await apply(source, change.ticker)
    except ValueError as error:
        return {**result, "status": "failed", "error": str(error)}
    return {**result, "status": "executed", "error": None}


async def _trade(cache: PriceCache, source: MarketDataSource, action: TradeAction) -> dict:
    """Execute one trade. TradeError is a ValueError."""
    result = {
        "ticker": action.ticker.strip().upper(),
        "side": action.side,
        "quantity": action.quantity,
    }
    try:
        done = await trade(cache, source, action.ticker, action.side, action.quantity)
    except ValueError as error:
        return {**result, "price": None, "status": "failed", "error": str(error)}
    result["quantity"] = done.quantity
    return {**result, "price": done.price, "status": "executed", "error": None}


async def execute_actions(
    cache: PriceCache, source: MarketDataSource, response: LLMResponse
) -> dict:
    """Run watchlist changes first, so a newly added ticker can be traded."""
    changes = [await _change_watchlist(source, change) for change in response.watchlist_changes]
    trades = [await _trade(cache, source, action) for action in response.trades]
    return {"trades": trades, "watchlist_changes": changes}
