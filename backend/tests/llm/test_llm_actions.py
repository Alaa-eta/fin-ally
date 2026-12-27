"""Action execution against the real trading and watchlist services."""

from app.llm.actions import execute_actions
from app.llm.schema import LLMResponse
from db import get_cash, get_positions, get_watchlist


def _reply(trades=(), changes=()) -> LLMResponse:
    return LLMResponse(
        message="x",
        trades=[{"side": side, "quantity": n, "ticker": t} for side, n, t in trades],
        watchlist_changes=[{"action": action, "ticker": t} for action, t in changes],
    )


async def test_executed_trade(cache, source):
    results = await execute_actions(cache, source, _reply([("buy", 2, "aapl")]))
    assert results["trades"] == [
        {
            "ticker": "AAPL",
            "side": "buy",
            "quantity": 2,
            "price": 100.0,
            "status": "executed",
            "error": None,
        }
    ]
    assert get_cash() == 9800.0


async def test_failed_trade_does_not_stop_the_next(cache, source):
    reply = _reply([("buy", 1000, "AAPL"), ("sell", 1, "AAPL"), ("buy", 1, "AAPL")])
    results = (await execute_actions(cache, source, reply))["trades"]
    assert [r["status"] for r in results] == ["failed", "failed", "executed"]
    assert results[0]["price"] is None
    assert results[0]["error"]
    assert get_positions()[0].quantity == 1


async def test_invalid_trades_fail(cache, source):
    reply = _reply([("buy", -1, "AAPL"), ("buy", 1, "TOOLONG"), ("buy", 1, "ZZZZ")])
    results = (await execute_actions(cache, source, reply))["trades"]
    assert [r["status"] for r in results] == ["failed"] * 3
    assert get_cash() == 10000.0


async def test_watchlist_changes(cache, source):
    reply = _reply(changes=[("add", "pypl"), ("add", "AAPL"), ("remove", "V"), ("remove", "ZZZZ")])
    results = (await execute_actions(cache, source, reply))["watchlist_changes"]
    assert results[0] == {"ticker": "PYPL", "action": "add", "status": "executed", "error": None}
    assert [r["status"] for r in results] == ["executed", "failed", "executed", "failed"]
    assert results[1]["error"]
    assert "PYPL" in get_watchlist()
    assert "V" not in get_watchlist()


async def test_watchlist_changes_run_before_trades(cache, source):
    reply = _reply([("buy", 1, "PYPL")], [("add", "PYPL")])
    results = await execute_actions(cache, source, reply)
    assert results["trades"][0]["status"] == "executed"
    assert results["trades"][0]["price"] == 50.0
