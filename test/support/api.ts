import { expect, type APIRequestContext } from '@playwright/test';

export type PriceUpdate = {
  ticker: string;
  price: number;
  previous_price: number;
  reference_price: number;
  timestamp: number;
  change: number;
  change_percent: number;
  day_change_percent: number;
  direction: 'up' | 'down' | 'flat';
};

export type Position = {
  ticker: string;
  quantity: number;
  avg_cost: number;
  current_price: number;
  market_value: number;
  unrealized_pnl: number;
  unrealized_pnl_percent: number;
  weight: number;
};

export type Portfolio = {
  cash_balance: number;
  positions_value: number;
  total_value: number;
  unrealized_pnl: number;
  positions: Position[];
};

export type TradeResult = {
  trade: { id: string; ticker: string; side: string; quantity: number; price: number; executed_at: string };
  portfolio: Portfolio;
};

/** Typed access to the backend, used for test setup and API checks. */
export class Api {
  constructor(
    readonly request: APIRequestContext,
    readonly baseURL: string,
  ) {}

  async portfolio(): Promise<Portfolio> {
    return (await this.request.get('/api/portfolio')).json();
  }

  async quantity(ticker: string): Promise<number> {
    return (await this.portfolio()).positions.find((p) => p.ticker === ticker)?.quantity ?? 0;
  }

  async watchlist(): Promise<PriceUpdate[]> {
    return (await (await this.request.get('/api/watchlist')).json()).watchlist;
  }

  async price(ticker: string): Promise<number> {
    return (await this.watchlist()).find((p) => p.ticker === ticker)!.price;
  }

  async trade(ticker: string, side: 'buy' | 'sell', quantity: number): Promise<TradeResult> {
    const response = await this.request.post('/api/portfolio/trade', { data: { ticker, side, quantity } });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  }

  /** Setup: the ticker is watched, with exactly this many shares held. */
  async prepare(ticker: string, shares: number) {
    await this.watch(ticker);
    const held = await this.quantity(ticker);
    if (held > 0) await this.trade(ticker, 'sell', held);
    if (shares > 0) await this.trade(ticker, 'buy', shares);
  }

  async watch(ticker: string) {
    const response = await this.request.post('/api/watchlist', { data: { ticker } });
    expect([201, 409]).toContain(response.status());
  }

  async unwatch(ticker: string) {
    const response = await this.request.delete(`/api/watchlist/${ticker}`);
    expect([200, 404]).toContain(response.status());
  }

  /** The first `count` events of a new SSE connection. */
  async streamEvents(count: number): Promise<Record<string, PriceUpdate>[]> {
    const abort = new AbortController();
    const response = await fetch(`${this.baseURL}/api/stream/prices`, { signal: abort.signal });
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    const events: Record<string, PriceUpdate>[] = [];
    const decoder = new TextDecoder();
    let buffer = '';
    for await (const chunk of response.body!) {
      buffer += decoder.decode(chunk, { stream: true }).replaceAll('\r', '');
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop()!;
      for (const block of blocks) {
        const data = block.split('\n').find((line) => line.startsWith('data:'));
        if (data) events.push(JSON.parse(data.slice(5)));
      }
      if (events.length >= count) break;
    }
    abort.abort();
    return events.slice(0, count);
  }
}
