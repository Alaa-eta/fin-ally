import type { Portfolio, Prices } from "./types";

export const STARTING_CASH = 10_000;

/** Revalue the portfolio with streamed prices; cash and quantities come from the API. */
export function revalue(portfolio: Portfolio, prices: Prices): Portfolio {
  const valued = portfolio.positions.map((position) => {
    const current_price = prices[position.ticker]?.price ?? position.current_price;
    const market_value = position.quantity * current_price;
    const cost = position.quantity * position.avg_cost;
    return {
      ...position,
      current_price,
      market_value,
      unrealized_pnl: market_value - cost,
      unrealized_pnl_percent: ((market_value - cost) / cost) * 100,
    };
  });
  const positions_value = valued.reduce((sum, position) => sum + position.market_value, 0);
  return {
    cash_balance: portfolio.cash_balance,
    positions_value,
    total_value: portfolio.cash_balance + positions_value,
    unrealized_pnl: valued.reduce((sum, position) => sum + position.unrealized_pnl, 0),
    positions: valued.map((position) => ({ ...position, weight: position.market_value / positions_value })),
  };
}
