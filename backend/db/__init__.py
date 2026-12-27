"""SQLite persistence for FinAlly."""

from .init import init_db
from .models import ChatMessage, Position, Snapshot, Trade
from .queries import (
    add_chat_message,
    add_to_watchlist,
    get_cash,
    get_chat_messages,
    get_positions,
    get_snapshots,
    get_watchlist,
    record_snapshot,
    remove_from_watchlist,
)
from .trades import TradeError, execute_trade

__all__ = [
    "ChatMessage",
    "Position",
    "Snapshot",
    "Trade",
    "TradeError",
    "add_chat_message",
    "add_to_watchlist",
    "execute_trade",
    "get_cash",
    "get_chat_messages",
    "get_positions",
    "get_snapshots",
    "get_watchlist",
    "init_db",
    "record_snapshot",
    "remove_from_watchlist",
]
