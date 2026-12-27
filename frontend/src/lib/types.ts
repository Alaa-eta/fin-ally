export type Direction = "up" | "down" | "flat";

export interface PriceUpdate {
  ticker: string;
  price: number;
  previous_price: number;
  reference_price: number;
  timestamp: number;
  change: number;
  change_percent: number;
  day_change_percent: number;
  direction: Direction;
}

export type Prices = Record<string, PriceUpdate>;

/** A watchlist entry; every number is null until the first price arrives. */
export type WatchlistItem = {
  [K in keyof PriceUpdate]: K extends "ticker" | "direction" ? PriceUpdate[K] : PriceUpdate[K] | null;
};

export interface Position {
  ticker: string;
  quantity: number;
  avg_cost: number;
  current_price: number;
  market_value: number;
  unrealized_pnl: number;
  unrealized_pnl_percent: number;
  weight: number;
}

export interface Portfolio {
  cash_balance: number;
  positions_value: number;
  total_value: number;
  unrealized_pnl: number;
  positions: Position[];
}

export type Side = "buy" | "sell";

export interface Trade {
  id: string;
  ticker: string;
  side: Side;
  quantity: number;
  price: number;
  executed_at: string;
}

export interface Snapshot {
  total_value: number;
  recorded_at: string;
}

export interface TradeAction {
  ticker: string;
  side: Side;
  quantity: number;
  price: number | null;
  status: string;
  error: string | null;
}

export interface WatchlistAction {
  ticker: string;
  action: "add" | "remove";
  status: string;
  error: string | null;
}

export interface ChatActions {
  trades: TradeAction[];
  watchlist_changes: WatchlistAction[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  actions: ChatActions | null;
}

/** A chart point; time is in whole seconds since the epoch. */
export interface Point {
  time: number;
  value: number;
}

export type ConnectionStatus = "connected" | "reconnecting" | "disconnected";
