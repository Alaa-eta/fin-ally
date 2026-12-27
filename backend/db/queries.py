"""Reads and single-statement writes. Insertion order (rowid) breaks timestamp ties."""

import json
import sqlite3

from .connection import USER_ID, connect, new_id, now
from .models import ChatMessage, Position, Snapshot


def select_cash(conn: sqlite3.Connection) -> float:
    row = conn.execute("SELECT cash_balance FROM users_profile WHERE id = ?", (USER_ID,))
    return row.fetchone()["cash_balance"]


def select_positions(conn: sqlite3.Connection) -> list[Position]:
    rows = conn.execute(
        "SELECT ticker, quantity, avg_cost FROM positions WHERE user_id = ? ORDER BY ticker",
        (USER_ID,),
    )
    return [Position(**row) for row in rows]


def insert_snapshot(conn: sqlite3.Connection, total_value: float) -> None:
    conn.execute(
        "INSERT INTO portfolio_snapshots (id, user_id, total_value, recorded_at)"
        " VALUES (?, ?, ?, ?)",
        (new_id(), USER_ID, total_value, now()),
    )


def get_cash() -> float:
    with connect() as conn:
        return select_cash(conn)


def get_positions() -> list[Position]:
    """Return open positions sorted by ticker."""
    with connect() as conn:
        return select_positions(conn)


def get_watchlist() -> list[str]:
    """Return watched tickers in the order they were added."""
    with connect() as conn:
        rows = conn.execute(
            "SELECT ticker FROM watchlist WHERE user_id = ? ORDER BY rowid", (USER_ID,)
        )
        return [row["ticker"] for row in rows]


def add_to_watchlist(ticker: str) -> bool:
    """Watch a ticker. Return False if it was already watched."""
    with connect() as conn:
        cursor = conn.execute(
            "INSERT INTO watchlist (id, user_id, ticker, added_at) VALUES (?, ?, ?, ?)"
            " ON CONFLICT (user_id, ticker) DO NOTHING",
            (new_id(), USER_ID, ticker, now()),
        )
        return cursor.rowcount == 1


def remove_from_watchlist(ticker: str) -> bool:
    """Stop watching a ticker. Return False if it was not watched."""
    with connect() as conn:
        cursor = conn.execute(
            "DELETE FROM watchlist WHERE user_id = ? AND ticker = ?", (USER_ID, ticker)
        )
        return cursor.rowcount == 1


def record_snapshot(total_value: float) -> None:
    with connect() as conn:
        insert_snapshot(conn, total_value)


def get_snapshots(limit: int = 1000) -> list[Snapshot]:
    """Return the latest snapshots, oldest first."""
    with connect() as conn:
        rows = conn.execute(
            "SELECT total_value, recorded_at FROM portfolio_snapshots"
            " WHERE user_id = ? ORDER BY rowid DESC LIMIT ?",
            (USER_ID, limit),
        ).fetchall()
    return [Snapshot(**row) for row in reversed(rows)]


def add_chat_message(role: str, content: str, actions: dict | None = None) -> None:
    """Store a chat message, with its executed actions as JSON."""
    with connect() as conn:
        conn.execute(
            "INSERT INTO chat_messages (id, user_id, role, content, actions, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (
                new_id(),
                USER_ID,
                role,
                content,
                None if actions is None else json.dumps(actions),
                now(),
            ),
        )


def get_chat_messages(limit: int = 20) -> list[ChatMessage]:
    """Return the latest chat messages, oldest first."""
    with connect() as conn:
        rows = conn.execute(
            "SELECT id, role, content, actions, created_at FROM chat_messages"
            " WHERE user_id = ? ORDER BY rowid DESC LIMIT ?",
            (USER_ID, limit),
        ).fetchall()
    return [_to_chat_message(row) for row in reversed(rows)]


def _to_chat_message(row: sqlite3.Row) -> ChatMessage:
    actions = json.loads(row["actions"]) if row["actions"] else None
    return ChatMessage(**{**row, "actions": actions})
