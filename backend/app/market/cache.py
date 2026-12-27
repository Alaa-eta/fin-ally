"""Shared in-memory price cache."""

import time
from threading import Lock

from .models import PriceUpdate


class PriceCache:
    """Thread-safe store of the latest price for each ticker.

    One market data source writes; SSE, portfolio and trading read.
    """

    def __init__(self) -> None:
        self._prices: dict[str, PriceUpdate] = {}
        self._lock = Lock()
        self._version = 0

    def update(
        self,
        ticker: str,
        price: float,
        timestamp: float | None = None,
        reference_price: float | None = None,
    ) -> PriceUpdate:
        """Record a new price and return the resulting PriceUpdate.

        Without a reference_price, the existing one is kept; a new ticker uses its first price.
        """
        price = round(price, 2)
        with self._lock:
            previous = self._prices.get(ticker)
            if reference_price is None:
                reference_price = previous.reference_price if previous else price
            update = PriceUpdate(
                ticker=ticker,
                price=price,
                previous_price=previous.price if previous else price,
                reference_price=round(reference_price, 2),
                timestamp=timestamp or time.time(),
            )
            self._prices[ticker] = update
            self._version += 1
            return update

    def get(self, ticker: str) -> PriceUpdate | None:
        """Latest update for a ticker, or None if unknown."""
        with self._lock:
            return self._prices.get(ticker)

    def get_price(self, ticker: str) -> float | None:
        """Latest price for a ticker, or None if unknown."""
        update = self.get(ticker)
        return update.price if update else None

    def get_all(self) -> dict[str, PriceUpdate]:
        """Copy of all latest updates."""
        with self._lock:
            return dict(self._prices)

    def get_prices(self) -> dict[str, float]:
        """All latest prices by ticker."""
        return {ticker: update.price for ticker, update in self.get_all().items()}

    def remove(self, ticker: str) -> None:
        """Forget a ticker."""
        with self._lock:
            self._prices.pop(ticker, None)
            self._version += 1

    @property
    def version(self) -> int:
        """Counter that increases on every change, for SSE change detection."""
        with self._lock:
            return self._version

    def __len__(self) -> int:
        with self._lock:
            return len(self._prices)

    def __contains__(self, ticker: str) -> bool:
        with self._lock:
            return ticker in self._prices
