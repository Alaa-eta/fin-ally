"""Schema creation and default seed data."""

from pathlib import Path

from .connection import USER_ID, connect, db_path, new_id, now, transaction

SCHEMA = Path(__file__).with_name("schema.sql")
DEFAULT_CASH = 10000.0
DEFAULT_TICKERS = ["AAPL", "GOOGL", "MSFT", "AMZN", "TSLA", "NVDA", "META", "JPM", "V", "NFLX"]


def init_db() -> None:
    """Create tables and seed a new database. Safe to run on every startup."""
    db_path().parent.mkdir(parents=True, exist_ok=True)
    with connect() as conn:
        conn.executescript(SCHEMA.read_text())
    _seed()


def _seed() -> None:
    """Insert the default user and watchlist, only when the user does not exist yet."""
    with transaction() as conn:
        created = conn.execute(
            "INSERT OR IGNORE INTO users_profile (id, cash_balance, created_at) VALUES (?, ?, ?)",
            (USER_ID, DEFAULT_CASH, now()),
        ).rowcount
        if created:
            conn.executemany(
                "INSERT INTO watchlist (id, user_id, ticker, added_at) VALUES (?, ?, ?, ?)",
                [(new_id(), USER_ID, ticker, now()) for ticker in DEFAULT_TICKERS],
            )
