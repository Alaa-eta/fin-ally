"""Atomic trade execution."""

import sqlite3
from concurrent.futures import ThreadPoolExecutor

import pytest

import db
from db import Position, TradeError, execute_trade
from db.connection import connect


def trade_rows() -> list[tuple]:
    with connect() as conn:
        return [tuple(row) for row in conn.execute("SELECT * FROM trades ORDER BY rowid")]


def state() -> tuple:
    return db.get_cash(), db.get_positions(), trade_rows(), db.get_snapshots()


def test_buy_updates_cash_position_and_log():
    trade = execute_trade("AAPL", "buy", 10, 190.0, {"AAPL": 190.0})
    assert (trade.ticker, trade.side, trade.quantity, trade.price) == ("AAPL", "buy", 10, 190.0)
    assert db.get_cash() == 8100.0
    assert db.get_positions() == [Position("AAPL", 10, 190.0)]
    assert trade_rows() == [(trade.id, "default", "AAPL", "buy", 10.0, 190.0, trade.executed_at)]


def test_buys_use_weighted_average_cost():
    execute_trade("AAPL", "buy", 10, 100.0, {})
    execute_trade("AAPL", "buy", 30, 200.0, {})
    assert db.get_positions() == [Position("AAPL", 40, 175.0)]


def test_partial_sell_at_a_loss_keeps_avg_cost():
    execute_trade("AAPL", "buy", 10, 100.0, {})
    execute_trade("AAPL", "sell", 4, 90.0, {})
    assert db.get_positions() == [Position("AAPL", 6, 100.0)]
    assert db.get_cash() == 9360.0


def test_full_sell_closes_position():
    execute_trade("AAPL", "buy", 10, 100.0, {})
    execute_trade("AAPL", "sell", 10, 110.0, {})
    assert db.get_positions() == []
    assert db.get_cash() == 10100.0


def test_dust_closes_position():
    execute_trade("AAPL", "buy", 1, 100.0, {})
    execute_trade("AAPL", "sell", 0.9999993, 100.0, {})
    assert db.get_positions() == []


def test_smallest_quantity_stays_open():
    execute_trade("AAPL", "buy", 0.3, 100.0, {})
    execute_trade("AAPL", "sell", 0.299999, 100.0, {})
    assert db.get_positions() == [Position("AAPL", 0.000001, 100.0)]


def test_fractional_buys_can_be_sold_in_full():
    """0.7 + 0.1 is 0.7999999999999999 in floating point."""
    execute_trade("AAPL", "buy", 0.7, 100.0, {})
    execute_trade("AAPL", "buy", 0.1, 100.0, {})
    execute_trade("AAPL", "sell", 0.8, 100.0, {})
    assert db.get_positions() == []


def test_can_spend_all_cash():
    execute_trade("AAPL", "buy", 100, 100.0, {})
    assert db.get_cash() == 0.0


@pytest.mark.parametrize(
    ("ticker", "side", "quantity", "message"),
    [
        ("AAPL", "buy", 1000, "Insufficient cash"),
        ("AAPL", "sell", 6, "Insufficient shares"),
        ("TSLA", "sell", 1, "Insufficient shares"),
    ],
)
def test_rejected_trade_changes_nothing(ticker, side, quantity, message):
    execute_trade("AAPL", "buy", 5, 100.0, {})
    before = state()
    with pytest.raises(TradeError, match=message):
        execute_trade(ticker, side, quantity, 100.0, {})
    assert state() == before


def test_failure_after_writes_rolls_back():
    """An invalid side passes the sell step and fails on the trade log."""
    execute_trade("AAPL", "buy", 5, 100.0, {})
    before = state()
    with pytest.raises(sqlite3.IntegrityError):
        execute_trade("AAPL", "short", 1, 100.0, {})
    assert state() == before


def test_snapshot_uses_prices_and_falls_back_to_avg_cost():
    execute_trade("AAPL", "buy", 10, 100.0, {"AAPL": 100.0})
    execute_trade("TSLA", "buy", 10, 200.0, {"AAPL": 110.0})
    assert [s.total_value for s in db.get_snapshots()] == [10000.0, 10100.0]


def test_positions_sorted_by_ticker():
    for ticker in ("TSLA", "AAPL", "MSFT"):
        execute_trade(ticker, "buy", 1, 10.0, {})
    assert [p.ticker for p in db.get_positions()] == ["AAPL", "MSFT", "TSLA"]


def test_concurrent_buys_never_overspend():
    def buy(_):
        try:
            execute_trade("AAPL", "buy", 10, 200.0, {})
            return True
        except TradeError:
            return False

    with ThreadPoolExecutor(8) as pool:
        filled = sum(pool.map(buy, range(8)))
    assert filled == 5
    assert db.get_cash() == 0.0
    assert db.get_positions() == [Position("AAPL", 50, 200.0)]
