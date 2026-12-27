"""Structured output the LLM must return."""

from typing import Literal

from pydantic import BaseModel, Field, FiniteFloat


def _drop_default(schema: dict) -> None:
    """Strict mode does not allow `default` in the JSON schema."""
    schema.pop("default", None)


class TradeAction(BaseModel):
    """A market order requested by the LLM."""

    ticker: str
    side: Literal["buy", "sell"]
    quantity: FiniteFloat


class WatchlistAction(BaseModel):
    """A watchlist change requested by the LLM."""

    ticker: str
    action: Literal["add", "remove"]


class LLMResponse(BaseModel):
    """The reply text and the actions to execute."""

    message: str
    trades: list[TradeAction] = Field(default=[], json_schema_extra=_drop_default)
    watchlist_changes: list[WatchlistAction] = Field(default=[], json_schema_extra=_drop_default)
