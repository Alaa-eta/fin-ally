import type { APIResponse } from '@playwright/test';
import { expect, test } from '../support/fixtures';

const number = expect.any(Number);
const string = expect.any(String);

const priceShape = {
  ticker: string,
  price: number,
  previous_price: number,
  reference_price: number,
  timestamp: number,
  change: number,
  change_percent: number,
  day_change_percent: number,
  direction: expect.stringMatching(/^(up|down|flat)$/),
};

/** A business error: `{"detail": "message"}`. */
async function expectError(response: APIResponse, status: number) {
  expect(response.status(), await response.text()).toBe(status);
  expect(await response.json()).toEqual({ detail: expect.stringMatching(/\S/) });
}

/** A malformed body: FastAPI's list of problems. */
async function expectInvalidBody(response: APIResponse) {
  expect(response.status(), await response.text()).toBe(422);
  expect((await response.json()).detail).toEqual(expect.any(Array));
}

test('health', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok' });
});

test('an unknown API path returns a JSON error', async ({ request }) => {
  await expectError(await request.get('/api/nope'), 404);
});

test('the stream sends every tracked ticker in each event, with moving prices', async ({ api }) => {
  const watched = (await api.watchlist()).map((item) => item.ticker);
  const events = await api.streamEvents(4);
  for (const event of events) {
    expect(Object.keys(event)).toEqual(expect.arrayContaining(watched));
    for (const [ticker, update] of Object.entries(event)) expect(update).toEqual({ ...priceShape, ticker });
  }
  expect(events.at(-1)).not.toEqual(events[0]);
});

test('stream values are consistent with each other', async ({ api }) => {
  const [event] = await api.streamEvents(1);
  for (const update of Object.values(event)) {
    const sign = Math.sign(update.price - update.previous_price);
    expect(update.direction).toBe(sign > 0 ? 'up' : sign < 0 ? 'down' : 'flat');
    expect(update.change).toBeCloseTo(update.price - update.previous_price, 2);
    expect(update.day_change_percent).toBeCloseTo((update.price / update.reference_price - 1) * 100, 1);
  }
});

test.describe('watchlist', () => {
  test('returns price objects', async ({ api }) => {
    for (const item of await api.watchlist()) expect(item).toEqual(priceShape);
  });

  test('add, reject a duplicate, remove, reject a second removal', async ({ api }) => {
    await api.unwatch('SHOP');

    const added = await api.request.post('/api/watchlist', { data: { ticker: ' shop ' } });
    expect(added.status()).toBe(201);
    expect(await added.json()).toEqual({ ticker: 'SHOP' });
    expect(await api.price('SHOP')).toBeGreaterThan(0);
    await expectError(await api.request.post('/api/watchlist', { data: { ticker: 'SHOP' } }), 409);

    const removed = await api.request.delete('/api/watchlist/SHOP');
    expect(removed.status()).toBe(200);
    expect(await removed.json()).toEqual({ ticker: 'SHOP' });
    await expectError(await api.request.delete('/api/watchlist/SHOP'), 404);
  });

  for (const ticker of ['', 'TOOLONG', 'BRK.B', '123']) {
    test(`rejects the invalid ticker "${ticker}"`, async ({ request }) => {
      await expectError(await request.post('/api/watchlist', { data: { ticker } }), 400);
    });
  }

  test('rejects a malformed body', async ({ request }) => {
    await expectInvalidBody(await request.post('/api/watchlist', { data: {} }));
  });
});

test.describe('portfolio', () => {
  test('a trade returns the fill and the updated portfolio', async ({ api }) => {
    await api.prepare('JPM', 0);
    const before = await api.portfolio();
    const { trade, portfolio } = await api.trade('JPM', 'buy', 1.5);

    expect(trade).toEqual({ id: string, ticker: 'JPM', side: 'buy', quantity: 1.5, price: number, executed_at: string });
    expect(Date.parse(trade.executed_at)).not.toBeNaN();
    expect(portfolio.cash_balance).toBeCloseTo(before.cash_balance - 1.5 * trade.price, 2);

    const position = portfolio.positions.find((p) => p.ticker === 'JPM')!;
    expect(position).toEqual({
      ticker: 'JPM',
      quantity: 1.5,
      avg_cost: number,
      current_price: number,
      market_value: number,
      unrealized_pnl: number,
      unrealized_pnl_percent: number,
      weight: number,
    });
    expect(position.avg_cost).toBeCloseTo(trade.price, 2);
  });

  test('totals and weights add up', async ({ api }) => {
    await api.prepare('JPM', 1);
    await api.prepare('V', 2);
    const portfolio = await api.portfolio();
    const sum = (pick: (p: (typeof portfolio.positions)[number]) => number) =>
      portfolio.positions.reduce((total, position) => total + pick(position), 0);

    expect(portfolio.total_value).toBeCloseTo(portfolio.cash_balance + portfolio.positions_value, 1);
    expect(sum((p) => p.market_value)).toBeCloseTo(portfolio.positions_value, 1);
    expect(sum((p) => p.unrealized_pnl)).toBeCloseTo(portfolio.unrealized_pnl, 1);
    expect(sum((p) => p.weight)).toBeCloseTo(1, 2);
  });

  test('a second buy averages the cost and a sell keeps it', async ({ api }) => {
    await api.prepare('V', 0);
    const first = (await api.trade('V', 'buy', 1)).trade.price;
    const bought = await api.trade('V', 'buy', 3);
    const cost = (p: typeof bought.portfolio) => p.positions.find((x) => x.ticker === 'V')!.avg_cost;
    expect(cost(bought.portfolio)).toBeCloseTo((first + 3 * bought.trade.price) / 4, 2);
    const sold = await api.trade('V', 'sell', 2);
    expect(cost(sold.portfolio)).toBe(cost(bought.portfolio));
  });

  test('rejected trades return 400 and change nothing', async ({ api }) => {
    await api.prepare('NFLX', 1);
    const before = await api.portfolio();
    const rejected = [
      { ticker: 'NFLX', side: 'buy', quantity: 1_000_000 },
      { ticker: 'NFLX', side: 'sell', quantity: 1.5 },
      { ticker: 'NFLX', side: 'buy', quantity: 0 },
      { ticker: 'NFLX', side: 'buy', quantity: -1 },
      { ticker: 'NFLX', side: 'buy', quantity: 0.0000001 },
      { ticker: 'QQQQ', side: 'buy', quantity: 1 },
      { ticker: 'BRK.B', side: 'buy', quantity: 1 },
    ];
    for (const data of rejected) {
      await test.step(JSON.stringify(data), async () => {
        await expectError(await api.request.post('/api/portfolio/trade', { data }), 400);
      });
    }
    const after = await api.portfolio();
    expect(after.cash_balance).toBe(before.cash_balance);
    expect(after.positions.map((p) => [p.ticker, p.quantity])).toEqual(
      before.positions.map((p) => [p.ticker, p.quantity]),
    );
  });

  test('parallel trades cannot overspend or oversell', async ({ api }) => {
    await api.prepare('NFLX', 0);
    const order = (side: string, quantity: number) =>
      api.request.post('/api/portfolio/trade', { data: { ticker: 'NFLX', side, quantity } });
    const statuses = async (responses: Promise<APIResponse>[]) =>
      (await Promise.all(responses)).map((response) => response.status()).sort();

    const third = (await api.portfolio()).cash_balance / (await api.price('NFLX')) / 3.3;
    const buys = await statuses(Array.from({ length: 8 }, () => order('buy', third)));
    expect(buys).toEqual([200, 200, 200, 400, 400, 400, 400, 400]);
    expect((await api.portfolio()).cash_balance).toBeGreaterThanOrEqual(0);

    const held = await api.quantity('NFLX');
    const sells = await statuses(Array.from({ length: 4 }, () => order('sell', held)));
    expect(sells).toEqual([200, 400, 400, 400]);
    expect(await api.quantity('NFLX')).toBe(0);
  });

  test('rejects malformed trade bodies', async ({ request }) => {
    const malformed = [
      {},
      { ticker: 'AAPL', side: 'hold', quantity: 1 },
      { ticker: 'AAPL', side: 'buy', quantity: 'many' },
      { ticker: 'AAPL', side: 'buy' },
    ];
    for (const data of malformed) {
      await test.step(JSON.stringify(data), async () => {
        await expectInvalidBody(await request.post('/api/portfolio/trade', { data }));
      });
    }
  });

  test('a trade adds a snapshot to the history, oldest first', async ({ api }) => {
    const { portfolio } = await api.trade('AAPL', 'buy', 1);
    const { snapshots } = await (await api.request.get('/api/portfolio/history')).json();
    for (const snapshot of snapshots) expect(snapshot).toEqual({ total_value: number, recorded_at: string });
    const times = snapshots.map((s: { recorded_at: string }) => Date.parse(s.recorded_at));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(Date.now() - times.at(-1)).toBeLessThan(10_000);
    expect(Math.abs(snapshots.at(-1).total_value - portfolio.total_value)).toBeLessThan(100);
  });
});

test.describe('chat', () => {
  test('replies with a message and the result of each action', async ({ api }) => {
    await api.prepare('MSFT', 0);
    const response = await api.request.post('/api/chat', { data: { message: 'buy 2 msft' } });
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({
      message: string,
      trades: [{ ticker: 'MSFT', side: 'buy', quantity: 2, price: number, status: 'executed', error: null }],
      watchlist_changes: [],
    });
    expect(await api.quantity('MSFT')).toBe(2);
  });

  test('reports a failed watchlist change', async ({ api }) => {
    await api.watch('AAPL');
    const response = await api.request.post('/api/chat', { data: { message: 'add AAPL' } });
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({
      message: string,
      trades: [],
      watchlist_changes: [{ ticker: 'AAPL', action: 'add', status: 'failed', error: expect.stringMatching(/\S/) }],
    });
  });

  test('stores both messages, with actions on the reply only', async ({ api }) => {
    const reply = await (await api.request.post('/api/chat', { data: { message: 'How am I doing?' } })).json();
    expect(reply.message).toContain('Mock response');
    const { messages } = await (await api.request.get('/api/chat')).json();
    expect(messages.slice(-2)).toEqual([
      { id: string, role: 'user', content: 'How am I doing?', actions: null, created_at: string },
      {
        id: string,
        role: 'assistant',
        content: reply.message,
        actions: { trades: [], watchlist_changes: [] },
        created_at: string,
      },
    ]);
  });

  test('rejects empty, oversized and broken messages', async ({ request }) => {
    await expectInvalidBody(await request.post('/api/chat', { data: { message: '' } }));
    await expectInvalidBody(await request.post('/api/chat', { data: { message: 'x'.repeat(4001) } }));
    // Half of a surrogate pair is valid JSON but not valid text.
    const brokenText = { data: '{"message": "\\ud800"}', headers: { 'Content-Type': 'application/json' } };
    await expectInvalidBody(await request.post('/api/chat', brokenText));
  });
});
