import { vi } from "vitest";
import type { Portfolio, Position, PriceUpdate } from "@/lib/types";

export function quote(ticker: string, price: number, over: Partial<PriceUpdate> = {}): PriceUpdate {
  return {
    ticker,
    price,
    previous_price: price,
    reference_price: 100,
    timestamp: 1000,
    change: 0,
    change_percent: 0,
    day_change_percent: price - 100,
    direction: "flat",
    ...over,
  };
}

export function position(ticker: string, quantity: number, avg_cost: number, current_price = avg_cost): Position {
  const market_value = quantity * current_price;
  const unrealized_pnl = market_value - quantity * avg_cost;
  return {
    ticker,
    quantity,
    avg_cost,
    current_price,
    market_value,
    unrealized_pnl,
    unrealized_pnl_percent: (current_price / avg_cost - 1) * 100,
    weight: 1,
  };
}

export function portfolio(cash_balance: number, positions: Position[] = []): Portfolio {
  const positions_value = positions.reduce((sum, item) => sum + item.market_value, 0);
  const unrealized_pnl = positions.reduce((sum, item) => sum + item.unrealized_pnl, 0);
  return { cash_balance, positions_value, total_value: cash_balance + positions_value, unrealized_pnl, positions };
}

type Reply = unknown | { status: number; body: unknown };

/** Answer fetch by "METHOD /path"; a reply with `status` sets the response code. */
export function mockApi(routes: Record<string, Reply | ((body: unknown) => Reply)>) {
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const route = routes[`${init.method ?? "GET"} ${url.replace("/api", "")}`];
    const reply = typeof route === "function" ? route(init.body && JSON.parse(init.body as string)) : route;
    const failed = reply && typeof reply === "object" && "status" in reply && "body" in reply;
    return failed
      ? new Response(JSON.stringify(reply.body), { status: reply.status as number })
      : new Response(JSON.stringify(reply));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** A controllable EventSource; `FakeEventSource.all` lists every one created. */
export class FakeEventSource {
  static CLOSED = 2;
  static all: FakeEventSource[] = [];
  static get latest() {
    return FakeEventSource.all.at(-1)!;
  }
  readyState = 0;
  onopen = () => {};
  onerror = () => {};
  onmessage: (event: { data: string }) => void = () => {};
  close = vi.fn();
  constructor(public url: string) {
    FakeEventSource.all.push(this);
  }
  send(...quotes: PriceUpdate[]) {
    this.onmessage({ data: JSON.stringify(Object.fromEntries(quotes.map((item) => [item.ticker, item]))) });
  }
}
