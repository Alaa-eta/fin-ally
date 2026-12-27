from unittest.mock import MagicMock

import pytest
from massive.exceptions import BadResponse
from massive.rest.models import TickerSnapshot

from app.market import PriceCache
from app.market.massive_client import MassiveDataSource


def snapshot(ticker="AAPL", **fields):
    """A snapshot parsed by the real client from the documented API response."""
    body = {
        "ticker": ticker,
        "lastTrade": {"p": 190.5, "t": 1605192894630916600},
        "min": {"c": 190.1, "t": 1684428600000},
        "prevDay": {"c": 188.0},
        "updated": 1605192894630916600,
    }
    return TickerSnapshot.from_dict(body | fields)


@pytest.fixture
async def massive():
    """A source with a mocked client that tracks AAPL."""
    source = MassiveDataSource("test-key", PriceCache(), poll_interval=60)
    source._client = MagicMock()
    source._client.get_snapshot_all.return_value = [snapshot()]
    await source.start(["AAPL"])
    yield source
    await source.stop()


async def test_start_polls_immediately(massive):
    update = massive._cache.get("AAPL")
    assert update.price == 190.5
    assert update.reference_price == 188
    assert update.timestamp == pytest.approx(1605192894.63, abs=0.01)
    assert massive._client.get_snapshot_all.call_args.kwargs == {"tickers": ["AAPL"]}


@pytest.mark.parametrize(
    ("fields", "price"),
    [
        ({"lastTrade": {}}, 190.1),
        ({"lastTrade": {}, "min": {"c": 0}}, 188.0),
    ],
)
async def test_price_without_trades(massive, fields, price):
    massive._client.get_snapshot_all.return_value = [snapshot(**fields)]
    await massive._poll_once()
    assert massive._cache.get_price("AAPL") == price


async def test_empty_and_untracked_snapshots_are_ignored(massive):
    await massive.add_ticker("ZZZZ")
    massive._client.get_snapshot_all.return_value = [
        TickerSnapshot.from_dict({"ticker": "ZZZZ"}),
        snapshot("GONE"),
    ]
    await massive._poll_once()
    assert list(massive._cache.get_prices()) == ["AAPL"]


async def test_api_error_keeps_the_last_prices(massive):
    massive._client.get_snapshot_all.side_effect = BadResponse("NOT_AUTHORIZED")
    await massive._poll_once()
    assert massive._cache.get_price("AAPL") == 190.5


async def test_add_and_remove(massive):
    await massive.add_ticker("V")
    await massive.add_ticker("V")
    assert massive.get_tickers() == ["AAPL", "V"]
    await massive.remove_ticker("AAPL")
    assert massive.get_tickers() == ["V"]
    assert "AAPL" not in massive._cache


async def test_no_tickers_makes_no_call(massive):
    await massive.remove_ticker("AAPL")
    massive._client.reset_mock()
    await massive._poll_once()
    massive._client.get_snapshot_all.assert_not_called()
