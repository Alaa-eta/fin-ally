"""Initialization, watchlist, snapshots and chat history."""

import sqlite3
from datetime import datetime, timedelta

import pytest

import db
from db.connection import DEFAULT_DB_PATH, connect, db_path
from db.init import DEFAULT_TICKERS


def test_init_seeds_defaults(database):
    assert database.exists()
    assert db.get_cash() == 10000.0
    assert db.get_watchlist() == DEFAULT_TICKERS
    assert db.get_positions() == []
    assert db.get_snapshots() == []
    assert db.get_chat_messages() == []


def test_init_again_keeps_data():
    db.execute_trade("AAPL", "buy", 1, 100.0, {})
    db.remove_from_watchlist("TSLA")
    db.init_db()
    assert db.get_cash() == 9900.0
    assert len(db.get_positions()) == 1
    assert "TSLA" not in db.get_watchlist()


def test_init_keeps_an_emptied_watchlist_empty():
    for ticker in DEFAULT_TICKERS:
        db.remove_from_watchlist(ticker)
    db.init_db()
    assert db.get_watchlist() == []


def test_db_path_is_read_per_connection(tmp_path, monkeypatch):
    db.add_to_watchlist("PYPL")
    monkeypatch.setenv("DB_PATH", str(tmp_path / "other.db"))
    db.init_db()
    assert "PYPL" not in db.get_watchlist()


def test_default_path_is_project_db_folder(monkeypatch):
    monkeypatch.delenv("DB_PATH")
    assert db_path() == DEFAULT_DB_PATH
    assert (DEFAULT_DB_PATH.parents[1] / "backend" / "db" / "schema.sql").exists()


def test_connection_is_closed():
    with connect() as conn:
        pass
    with pytest.raises(sqlite3.ProgrammingError, match="closed"):
        conn.execute("SELECT 1")


def test_watchlist_add_and_remove():
    assert db.add_to_watchlist("PYPL") is True
    assert db.add_to_watchlist("PYPL") is False
    assert db.get_watchlist() == [*DEFAULT_TICKERS, "PYPL"]
    assert db.remove_from_watchlist("PYPL") is True
    assert db.remove_from_watchlist("PYPL") is False


def test_readded_ticker_goes_last():
    db.remove_from_watchlist("AAPL")
    db.add_to_watchlist("AAPL")
    assert db.get_watchlist() == [*DEFAULT_TICKERS[1:], "AAPL"]


def test_snapshots_latest_limit_oldest_first():
    for value in (1.0, 2.0, 3.0):
        db.record_snapshot(value)
    assert [s.total_value for s in db.get_snapshots()] == [1.0, 2.0, 3.0]
    assert [s.total_value for s in db.get_snapshots(limit=2)] == [2.0, 3.0]


def test_snapshots_default_limit():
    with connect() as conn:
        conn.execute("BEGIN")
        conn.executemany(
            "INSERT INTO portfolio_snapshots (id, total_value, recorded_at) VALUES (?, ?, '')",
            [(str(i), i) for i in range(1001)],
        )
        conn.execute("COMMIT")
    snapshots = db.get_snapshots()
    assert (len(snapshots), snapshots[0].total_value) == (1000, 1.0)


def test_timestamps_are_utc():
    db.record_snapshot(1.0)
    recorded_at = datetime.fromisoformat(db.get_snapshots()[0].recorded_at)
    assert recorded_at.utcoffset() == timedelta(0)


def test_chat_actions_round_trip():
    actions = {"trades": [{"ticker": "AAPL", "price": None}], "watchlist_changes": []}
    db.add_chat_message("user", "buy")
    db.add_chat_message("assistant", "done", actions)
    user, assistant = db.get_chat_messages()
    assert (user.role, user.content, user.actions) == ("user", "buy", None)
    assert (assistant.role, assistant.actions) == ("assistant", actions)
    assert user.id != assistant.id


def test_chat_latest_limit_oldest_first():
    for i in range(25):
        db.add_chat_message("user", str(i))
    assert [m.content for m in db.get_chat_messages()] == [str(i) for i in range(5, 25)]
    assert [m.content for m in db.get_chat_messages(limit=2)] == ["23", "24"]
