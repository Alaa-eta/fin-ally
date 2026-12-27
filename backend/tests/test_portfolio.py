import pytest

from app.portfolio import build_portfolio
from db import execute_trade

pytestmark = pytest.mark.usefixtures("database")


def test_empty_portfolio(cache):
    assert build_portfolio(cache) == {
        "cash_balance": 10000,
        "positions_value": 0,
        "total_value": 10000,
        "unrealized_pnl": 0,
        "positions": [],
    }


def test_values_profit_loss_and_weight(cache):
    execute_trade("AAPL", "buy", 10, 80.0, {})
    execute_trade("V", "buy", 10, 400.0, {})
    cache.update("V", 300)
    portfolio = build_portfolio(cache)
    assert portfolio["cash_balance"] == 5200
    assert portfolio["positions_value"] == 4000
    assert portfolio["total_value"] == 9200
    assert portfolio["unrealized_pnl"] == -800
    assert portfolio["positions"][0] == {
        "ticker": "AAPL",
        "quantity": 10,
        "avg_cost": 80,
        "current_price": 100,
        "market_value": 1000,
        "unrealized_pnl": 200,
        "unrealized_pnl_percent": 25,
        "weight": 0.25,
    }
    assert portfolio["positions"][1]["unrealized_pnl"] == -1000


def test_position_without_a_price_counts_at_average_cost(cache):
    execute_trade("ZZZZ", "buy", 2, 50.0, {})
    portfolio = build_portfolio(cache)
    assert portfolio["positions"][0]["current_price"] == 50
    assert portfolio["positions"][0]["unrealized_pnl"] == 0
    assert portfolio["total_value"] == 10000
