"""Real market data from the Massive (formerly Polygon.io) REST API."""

import asyncio
import logging

from massive import RESTClient
from massive.exceptions import BadResponse
from massive.rest.models import SnapshotMarketType, TickerSnapshot
from urllib3.exceptions import HTTPError

from .cache import PriceCache
from .interface import MarketDataSource

logger = logging.getLogger(__name__)

NANOSECONDS = 1e9


class MassiveDataSource(MarketDataSource):
    """Polls one snapshot call for all tracked tickers and writes it to the PriceCache.

    The default 15s interval stays within 5 requests per minute.
    """

    def __init__(self, api_key: str, price_cache: PriceCache, poll_interval: float = 15.0) -> None:
        self._client = RESTClient(api_key=api_key)
        self._cache = price_cache
        self._interval = poll_interval
        self._tickers: list[str] = []
        self._task: asyncio.Task | None = None

    async def start(self, tickers: list[str]) -> None:
        self._tickers = list(tickers)
        await self._poll_once()
        self._task = asyncio.create_task(self._poll_loop(), name="massive-poller")

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
            await asyncio.gather(self._task, return_exceptions=True)
            self._task = None

    async def add_ticker(self, ticker: str) -> None:
        if ticker not in self._tickers:
            self._tickers.append(ticker)

    async def remove_ticker(self, ticker: str) -> None:
        self._tickers = [t for t in self._tickers if t != ticker]
        self._cache.remove(ticker)

    def get_tickers(self) -> list[str]:
        return list(self._tickers)

    async def _poll_loop(self) -> None:
        while True:
            await asyncio.sleep(self._interval)
            await self._poll_once()

    async def _poll_once(self) -> None:
        """Fetch and store one round of snapshots. Failures are logged and retried next time."""
        if not self._tickers:
            return
        try:
            snapshots = await asyncio.to_thread(self._fetch_snapshots, self.get_tickers())
        except (BadResponse, HTTPError) as error:
            logger.error("Massive poll failed: %s", error)
            return
        for snapshot in snapshots:
            self._store(snapshot)

    def _fetch_snapshots(self, tickers: list[str]) -> list[TickerSnapshot]:
        """Blocking API call; runs in a thread."""
        return self._client.get_snapshot_all(SnapshotMarketType.STOCKS, tickers=tickers)

    def _store(self, snapshot: TickerSnapshot) -> None:
        """Write a snapshot to the cache, unless it is empty or was removed during the poll."""
        price = _latest_price(snapshot)
        if price is None or snapshot.ticker not in self._tickers:
            return
        self._cache.update(
            ticker=snapshot.ticker,
            price=price,
            timestamp=(snapshot.updated or 0) / NANOSECONDS,
            reference_price=(snapshot.prev_day and snapshot.prev_day.close) or None,
        )


def _latest_price(snapshot: TickerSnapshot) -> float | None:
    """Last trade, else the latest minute bar, else the previous close.

    Trades are only returned on some plans, and bars are empty before the market opens.
    """
    trade, minute, previous_day = snapshot.last_trade, snapshot.min, snapshot.prev_day
    return (
        (trade and trade.price)
        or (minute and minute.close)
        or (previous_day and previous_day.close)
        or None
    )
