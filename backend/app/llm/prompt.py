"""Builds the messages sent to the LLM."""

import json

from app.market import PriceCache
from app.portfolio import build_portfolio
from app.watchlist import list_watchlist
from db import ChatMessage

SYSTEM_PROMPT = """You are FinAlly, an AI trading assistant in a simulated trading workstation. \
The money is virtual; trades are market orders that fill instantly at the current price, with no fees.

What you do:
- Analyze portfolio composition, risk concentration and P&L, using the numbers you are given.
- Suggest trades with brief reasoning.
- Put a trade in `trades` only when the user asks for it or agrees to it. Never trade otherwise.
- Manage the watchlist through `watchlist_changes` when the user asks or when it clearly helps them.
- Be concise and data-driven: a few short sentences with the numbers that matter.
- The chat shows `message` as plain text. Never use Markdown: no asterisks, bullet lists, tables, \
headings or backticks. No emojis.

How actions work:
- Actions run after you reply: watchlist changes first, then trades in order.
- An action can still be rejected, so describe it as an order being placed, not as completed. \
The user sees the actual result next to your message.
- Buys need enough cash and sells need enough shares. If a request cannot work, say why and \
leave the trade out.
- Tickers are 1 to 5 letters. A ticker with no known price must be added to the watchlist in the \
same reply before it can be bought.
- Results of your earlier actions appear in the conversation. Be honest about any that failed.

Always answer with JSON matching the schema. Use empty lists when there are no actions."""


def _portfolio_with_shares(cache: PriceCache) -> dict:
    """The portfolio with shares of total value, cash included, instead of the API's `weight`."""
    portfolio = build_portfolio(cache)
    total = portfolio["total_value"]
    portfolio["cash_percent_of_total_value"] = round(portfolio["cash_balance"] / total * 100, 2)
    for position in portfolio["positions"]:
        del position["weight"]
        share = position["market_value"] / total * 100
        position["percent_of_total_value_including_cash"] = round(share, 2)
    return portfolio


def _portfolio_context(cache: PriceCache) -> str:
    """Current portfolio and watchlist as JSON."""
    context = {"portfolio": _portfolio_with_shares(cache), "watchlist": list_watchlist(cache)}
    return f"Current portfolio and live prices:\n{json.dumps(context)}"


def _history_messages(message: ChatMessage) -> list[dict]:
    """One stored message, followed by the results of its actions if it had any."""
    messages = [{"role": message.role, "content": message.content}]
    if message.actions and any(message.actions.values()):
        results = f"Results of the actions in your last reply:\n{json.dumps(message.actions)}"
        messages.append({"role": "system", "content": results})
    return messages


def build_messages(cache: PriceCache, history: list[ChatMessage], user_message: str) -> list[dict]:
    """System prompt, portfolio context, conversation history and the new message."""
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "system", "content": _portfolio_context(cache)},
        *(entry for message in history for entry in _history_messages(message)),
        {"role": "user", "content": user_message},
    ]
