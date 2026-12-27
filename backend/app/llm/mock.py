"""Deterministic replies for LLM_MOCK=true."""

import re

from app.llm.schema import LLMResponse, TradeAction, WatchlistAction

TRADE = r"\b{side}\b(?:\s+(\d+(?:\.\d+)?))?(?:\s+([a-z]{{1,5}})\b)?"
WATCHLIST = r"\b{action}\s+([a-z]{{1,5}})\b"


def mock_response(message: str) -> LLMResponse:
    """Map the message to an action; the first match wins."""
    for side in ("buy", "sell"):
        if match := re.search(TRADE.format(side=side), message, re.IGNORECASE):
            quantity = float(match[1] or 1)
            ticker = (match[2] or "AAPL").upper()
            trade = TradeAction(ticker=ticker, side=side, quantity=quantity)
            return LLMResponse(message=f"Mock order: {side} {quantity:g} {ticker}.", trades=[trade])

    for action in ("add", "remove"):
        if match := re.search(WATCHLIST.format(action=action), message, re.IGNORECASE):
            ticker = match[1].upper()
            change = WatchlistAction(ticker=ticker, action=action)
            text = f"Mock watchlist change: {action} {ticker}."
            return LLMResponse(message=text, watchlist_changes=[change])

    return LLMResponse(message="Mock response: your portfolio looks fine.")
