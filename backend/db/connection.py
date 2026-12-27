"""SQLite connections, opened per call and always closed."""

import os
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

DEFAULT_DB_PATH = Path(__file__).resolve().parents[2] / "db" / "finally.db"
USER_ID = "default"


def db_path() -> Path:
    """Return the database file, reading DB_PATH at call time."""
    return Path(os.environ.get("DB_PATH", DEFAULT_DB_PATH))


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    """Yield an autocommit connection and close it afterwards."""
    conn = sqlite3.connect(db_path(), isolation_level=None)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()


@contextmanager
def transaction() -> Iterator[sqlite3.Connection]:
    """Yield a connection holding the write lock; commit on success, roll back on error."""
    with connect() as conn, conn:
        conn.execute("BEGIN IMMEDIATE")
        yield conn


def new_id() -> str:
    return str(uuid4())


def now() -> str:
    """Return the current time as ISO 8601 UTC."""
    return datetime.now(UTC).isoformat()
