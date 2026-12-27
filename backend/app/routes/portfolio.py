"""Portfolio and trading endpoints."""

from dataclasses import asdict
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from app.portfolio import build_portfolio
from app.trading import trade
from db import TradeError, get_snapshots

router = APIRouter(prefix="/api/portfolio", tags=["portfolio"])


class TradeRequest(BaseModel):
    """Body of POST /api/portfolio/trade."""

    ticker: str
    quantity: float
    side: Literal["buy", "sell"]


@router.get("")
async def read_portfolio(request: Request) -> dict:
    """Cash, positions and totals at live prices."""
    return build_portfolio(request.app.state.price_cache)


@router.post("/trade")
async def execute(body: TradeRequest, request: Request) -> dict:
    """Execute a market order and return it with the updated portfolio."""
    state = request.app.state
    try:
        executed = await trade(
            state.price_cache, state.market_source, body.ticker, body.side, body.quantity
        )
    except TradeError as error:
        raise HTTPException(400, str(error)) from error
    return {"trade": asdict(executed), "portfolio": build_portfolio(state.price_cache)}


@router.get("/history")
async def read_history() -> dict:
    """Portfolio value over time, oldest first."""
    return {"snapshots": [asdict(snapshot) for snapshot in get_snapshots()]}
