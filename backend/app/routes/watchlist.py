"""Watchlist endpoints."""

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from app.watchlist import (
    AlreadyWatchedError,
    NotWatchedError,
    add_ticker,
    list_watchlist,
    remove_ticker,
)

router = APIRouter(prefix="/api/watchlist", tags=["watchlist"])


class AddTickerRequest(BaseModel):
    """Body of POST /api/watchlist."""

    ticker: str


@router.get("")
async def read_watchlist(request: Request) -> dict:
    """Watched tickers with latest prices."""
    return {"watchlist": list_watchlist(request.app.state.price_cache)}


@router.post("", status_code=201)
async def add(body: AddTickerRequest, request: Request) -> dict:
    """Add a ticker."""
    try:
        return {"ticker": await add_ticker(request.app.state.market_source, body.ticker)}
    except AlreadyWatchedError as error:
        raise HTTPException(409, str(error)) from error
    except ValueError as error:
        raise HTTPException(400, str(error)) from error


@router.delete("/{ticker}")
async def remove(ticker: str, request: Request) -> dict:
    """Remove a ticker."""
    try:
        return {"ticker": await remove_ticker(request.app.state.market_source, ticker)}
    except NotWatchedError as error:
        raise HTTPException(404, str(error)) from error
    except ValueError as error:
        raise HTTPException(400, str(error)) from error
