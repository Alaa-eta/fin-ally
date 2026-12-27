"""Atomic trade execution."""

import sqlite3

from .connection import USER_ID, new_id, now, transaction
from .models import Position, Trade
from .queries import insert_snapshot, select_cash, select_positions

MIN_QUANTITY = 1e-6
PRECISION = 9  # decimals kept, so float noise never blocks selling a full position


class TradeError(ValueError):
    """A rejected trade. The message is shown to the user."""


def execute_trade(
    ticker: str, side: str, quantity: float, price: float, prices: dict[str, float]
) -> Trade:
    """Update cash and position, log the trade and record a snapshot in one transaction."""
    trade = Trade(new_id(), ticker, side, quantity, price, now())
    with transaction() as conn:
        held = _held(conn, ticker)
        if side == "buy":
            _buy(conn, trade, held)
        else:
            _sell(conn, trade, held)
        _log_trade(conn, trade)
        insert_snapshot(conn, _total_value(conn, prices))
    return trade


def _held(conn: sqlite3.Connection, ticker: str) -> Position:
    """Return the position, or an empty one if the ticker is not held."""
    positions = {position.ticker: position for position in select_positions(conn)}
    return positions.get(ticker, Position(ticker, 0.0, 0.0))


def _buy(conn: sqlite3.Connection, trade: Trade, held: Position) -> None:
    cost = round(trade.quantity * trade.price, PRECISION)
    cash = select_cash(conn)
    if cost > cash:
        raise TradeError(
            f"Insufficient cash: {trade.quantity:g} {trade.ticker} costs ${cost:,.2f}, "
            f"you have ${cash:,.2f}"
        )
    quantity = round(held.quantity + trade.quantity, PRECISION)
    avg_cost = (held.quantity * held.avg_cost + cost) / quantity
    _set_cash(conn, cash - cost)
    _save_position(conn, Position(trade.ticker, quantity, avg_cost))


def _sell(conn: sqlite3.Connection, trade: Trade, held: Position) -> None:
    if trade.quantity > held.quantity:
        raise TradeError(
            f"Insufficient shares: cannot sell {trade.quantity:g} {trade.ticker}, "
            f"you have {held.quantity:g}"
        )
    _set_cash(conn, select_cash(conn) + trade.quantity * trade.price)
    remaining = round(held.quantity - trade.quantity, PRECISION)
    if remaining < MIN_QUANTITY:
        conn.execute(
            "DELETE FROM positions WHERE user_id = ? AND ticker = ?", (USER_ID, trade.ticker)
        )
    else:
        _save_position(conn, Position(trade.ticker, remaining, held.avg_cost))


def _set_cash(conn: sqlite3.Connection, cash: float) -> None:
    conn.execute(
        "UPDATE users_profile SET cash_balance = ? WHERE id = ?", (round(cash, PRECISION), USER_ID)
    )


def _save_position(conn: sqlite3.Connection, position: Position) -> None:
    conn.execute(
        "INSERT INTO positions (id, user_id, ticker, quantity, avg_cost, updated_at)"
        " VALUES (?, ?, ?, ?, ?, ?)"
        " ON CONFLICT (user_id, ticker) DO UPDATE SET quantity = excluded.quantity,"
        " avg_cost = excluded.avg_cost, updated_at = excluded.updated_at",
        (new_id(), USER_ID, position.ticker, position.quantity, position.avg_cost, now()),
    )


def _log_trade(conn: sqlite3.Connection, trade: Trade) -> None:
    conn.execute(
        "INSERT INTO trades (id, user_id, ticker, side, quantity, price, executed_at)"
        " VALUES (?, ?, ?, ?, ?, ?, ?)",
        (
            trade.id,
            USER_ID,
            trade.ticker,
            trade.side,
            trade.quantity,
            trade.price,
            trade.executed_at,
        ),
    )


def _total_value(conn: sqlite3.Connection, prices: dict[str, float]) -> float:
    """Return cash plus positions, valuing unpriced positions at average cost."""
    return select_cash(conn) + sum(
        position.quantity * prices.get(position.ticker, position.avg_cost)
        for position in select_positions(conn)
    )
