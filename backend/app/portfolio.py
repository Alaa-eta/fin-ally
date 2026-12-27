"""Portfolio valuation at live prices."""

from app.market import PriceCache
from db import Position, get_cash, get_positions


def build_portfolio(cache: PriceCache) -> dict:
    """Cash, valued positions and totals. Money is rounded to cents."""
    positions = [_value_position(cache, position) for position in get_positions()]
    positions_value = round(sum(p["market_value"] for p in positions), 2)
    for position in positions:
        position["weight"] = position["market_value"] / positions_value if positions_value else 0.0
    cash = round(get_cash(), 2)
    return {
        "cash_balance": cash,
        "positions_value": positions_value,
        "total_value": round(cash + positions_value, 2),
        "unrealized_pnl": round(sum(p["unrealized_pnl"] for p in positions), 2),
        "positions": positions,
    }


def _value_position(cache: PriceCache, position: Position) -> dict:
    """Value one position; without a live price it counts at average cost."""
    price = cache.get_price(position.ticker) or position.avg_cost
    gain_per_share = price - position.avg_cost
    return {
        "ticker": position.ticker,
        "quantity": position.quantity,
        "avg_cost": position.avg_cost,
        "current_price": price,
        "market_value": round(position.quantity * price, 2),
        "unrealized_pnl": round(position.quantity * gain_per_share, 2),
        "unrealized_pnl_percent": round(gain_per_share / position.avg_cost * 100, 4),
    }
