"""Records returned by the database package."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Position:
    ticker: str
    quantity: float
    avg_cost: float


@dataclass(frozen=True)
class Trade:
    id: str
    ticker: str
    side: str
    quantity: float
    price: float
    executed_at: str


@dataclass(frozen=True)
class Snapshot:
    total_value: float
    recorded_at: str


@dataclass(frozen=True)
class ChatMessage:
    id: str
    role: str
    content: str
    actions: dict | None
    created_at: str
