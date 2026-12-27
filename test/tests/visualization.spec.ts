import { expect, test } from '../support/fixtures';
import { coloredPixels, fillColor } from '../support/terminal';

test('the heatmap colors by P&L and sizes by weight', async ({ api, page, terminal }) => {
  await api.watch('AAPL');
  await api.watch('TSLA');
  const position = async (ticker: string, quantity: number, costFactor: number) => {
    const current_price = await api.price(ticker);
    const avg_cost = current_price * costFactor;
    const market_value = quantity * current_price;
    const unrealized_pnl = market_value - quantity * avg_cost;
    const unrealized_pnl_percent = (1 / costFactor - 1) * 100;
    return { ticker, quantity, avg_cost, current_price, market_value, unrealized_pnl, unrealized_pnl_percent };
  };
  // Live P&L direction is random, so the server's answer is replaced by one clear winner and one clear loser.
  const pair = [await position('AAPL', 100, 0.5), await position('TSLA', 10, 2)];
  const positions_value = pair[0].market_value + pair[1].market_value;
  await page.route('**/api/portfolio', (route) =>
    route.fulfill({
      json: {
        cash_balance: 1000,
        positions_value,
        total_value: positions_value + 1000,
        unrealized_pnl: pair[0].unrealized_pnl + pair[1].unrealized_pnl,
        positions: pair.map((p) => ({ ...p, weight: p.market_value / positions_value })),
      },
    }),
  );
  await terminal.open();

  await expect(terminal.tile('AAPL')).toHaveAttribute('data-pnl', 'profit');
  await expect(terminal.tile('TSLA')).toHaveAttribute('data-pnl', 'loss');
  await expect(async () => {
    const [profitRed, profitGreen] = await fillColor(terminal.tile('AAPL'));
    const [lossRed, lossGreen] = await fillColor(terminal.tile('TSLA'));
    expect(profitGreen).toBeGreaterThan(profitRed);
    expect(lossRed).toBeGreaterThan(lossGreen);
  }).toPass({ timeout: 5000 });

  const area = async (ticker: string) => {
    const box = (await terminal.tile(ticker).boundingBox())!;
    return box.width * box.height;
  };
  const expected = pair[0].market_value / pair[1].market_value;
  const actual = (await area('AAPL')) / (await area('TSLA'));
  expect(actual).toBeGreaterThan(expected * 0.7);
  expect(actual).toBeLessThan(expected * 1.4);
});

test('a real position turns to profit or loss as its price moves', async ({ api, terminal }) => {
  await api.prepare('NVDA', 2);
  await terminal.open();
  await expect(terminal.heatmap).toBeVisible();
  await expect(terminal.tile('NVDA')).toHaveAttribute('data-pnl', /^(profit|loss)$/);
});

test('the P&L chart draws the recorded snapshots', async ({ api, terminal }) => {
  // Trades in quick succession also give snapshots within the same second.
  await api.prepare('META', 1);
  await api.trade('META', 'buy', 1);
  await api.trade('META', 'sell', 2);
  const { snapshots } = await (await api.request.get('/api/portfolio/history')).json();
  expect(snapshots.length).toBeGreaterThanOrEqual(3);

  await terminal.open();
  await expect(terminal.pnlChart).toBeVisible();
  await expect.poll(() => coloredPixels(terminal.pnlChart)).toBeGreaterThan(20);
});

test('a trade refreshes the P&L chart data', async ({ api, page, terminal }) => {
  await api.prepare('META', 0);
  await terminal.open();
  const refresh = page.waitForResponse('**/api/portfolio/history');
  await terminal.trade('buy', 'META', 1);
  const { snapshots } = await (await refresh).json();
  expect(snapshots.length).toBeGreaterThan(0);
});
