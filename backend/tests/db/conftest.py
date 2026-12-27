import pytest

from db import init_db


@pytest.fixture(autouse=True)
def database(tmp_path, monkeypatch):
    """Point DB_PATH at a fresh, seeded database for each test."""
    path = tmp_path / "nested" / "test.db"
    monkeypatch.setenv("DB_PATH", str(path))
    init_db()
    return path
