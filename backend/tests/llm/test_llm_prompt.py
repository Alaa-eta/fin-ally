"""Messages sent to the LLM."""

import json

from app.llm.prompt import SYSTEM_PROMPT, build_messages
from db import add_chat_message, execute_trade, get_chat_messages

FAILED = {
    "trades": [
        {
            "ticker": "AAPL",
            "side": "buy",
            "quantity": 999,
            "price": None,
            "status": "failed",
            "error": "Insufficient cash",
        }
    ],
    "watchlist_changes": [],
}


def test_context_and_new_message(cache):
    messages = build_messages(cache, [], "Hi")
    assert messages[0] == {"role": "system", "content": SYSTEM_PROMPT}
    assert '"cash_balance": 10000.0' in messages[1]["content"]
    assert '"watchlist"' in messages[1]["content"]
    assert messages[-1] == {"role": "user", "content": "Hi"}


def test_context_shares_include_cash(cache):
    execute_trade("AAPL", "buy", 25, 100.0, cache.get_prices())
    context = build_messages(cache, [], "Hi")[1]["content"]
    portfolio = json.loads(context.split("\n", 1)[1])["portfolio"]
    [position] = portfolio["positions"]
    assert position["percent_of_total_value_including_cash"] == 25.0
    assert portfolio["cash_percent_of_total_value"] == 75.0
    assert "weight" not in position


def test_history_includes_failed_actions(cache):
    add_chat_message("user", "buy 999")
    add_chat_message("assistant", "Placing the order", FAILED)
    messages = build_messages(cache, get_chat_messages(), "Did it work?")
    assert [m["role"] for m in messages[2:]] == ["user", "assistant", "system", "user"]
    assert "Insufficient cash" in messages[4]["content"]


def test_history_without_actions_has_no_results(cache):
    add_chat_message("assistant", "Hello", {"trades": [], "watchlist_changes": []})
    messages = build_messages(cache, get_chat_messages(), "Hi")
    assert [m["role"] for m in messages[2:]] == ["assistant", "user"]
