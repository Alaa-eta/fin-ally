"""Price data model."""

from dataclasses import dataclass


def _percent_change(price: float, base: float) -> float:
    return round((price - base) / base * 100, 4) if base else 0.0


@dataclass(frozen=True, slots=True)
class PriceUpdate:
    """Immutable snapshot of a single ticker's price at a point in time."""

    ticker: str
    price: float
    previous_price: float
    reference_price: float  # Simulator: first price. Massive: previous close.
    timestamp: float  # Unix seconds

    @property
    def change(self) -> float:
        """Absolute price change from the previous update."""
        return round(self.price - self.previous_price, 4)

    @property
    def change_percent(self) -> float:
        """Percentage change from the previous update."""
        return _percent_change(self.price, self.previous_price)

    @property
    def day_change_percent(self) -> float:
        """Percentage change from the reference price."""
        return _percent_change(self.price, self.reference_price)

    @property
    def direction(self) -> str:
        """'up', 'down' or 'flat'."""
        if self.price > self.previous_price:
            return "up"
        if self.price < self.previous_price:
            return "down"
        return "flat"

    def to_dict(self) -> dict:
        """Serialize for SSE and REST responses."""
        return {
            "ticker": self.ticker,
            "price": self.price,
            "previous_price": self.previous_price,
            "reference_price": self.reference_price,
            "timestamp": self.timestamp,
            "change": self.change,
            "change_percent": self.change_percent,
            "day_change_percent": self.day_change_percent,
            "direction": self.direction,
        }
