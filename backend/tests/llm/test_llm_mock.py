"""Mock triggers from the team contract."""

import pytest

from app.llm.mock import mock_response


@pytest.mark.parametrize(
    ("message", "expected"),
    [
        ("buy", ("buy", 1, "AAPL")),
        ("buy 5", ("buy", 5, "AAPL")),
        ("buy TSLA", ("buy", 1, "TSLA")),
        ("Please BUY 2.5 nvda now", ("buy", 2.5, "NVDA")),
        ("sell", ("sell", 1, "AAPL")),
        ("Sell 3 MSFT", ("sell", 3, "MSFT")),
        ("sell 1 V then buy 2 JPM", ("buy", 2, "JPM")),
    ],
)
def test_trades(message, expected):
    response = mock_response(message)
    [trade] = response.trades
    assert (trade.side, trade.quantity, trade.ticker) == expected
    assert response.watchlist_changes == []


@pytest.mark.parametrize(
    ("message", "expected"),
    [("add PYPL", ("add", "PYPL")), ("Remove nflx please", ("remove", "NFLX"))],
)
def test_watchlist_changes(message, expected):
    response = mock_response(message)
    [change] = response.watchlist_changes
    assert (change.action, change.ticker) == expected
    assert response.trades == []


@pytest.mark.parametrize("message", ["How is my portfolio?", "address the risk", "add"])
def test_anything_else_has_no_actions(message):
    response = mock_response(message)
    assert "Mock response" in response.message
    assert response.trades == response.watchlist_changes == []
