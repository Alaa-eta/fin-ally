import { expect, test } from '../support/fixtures';
import { coloredPixels } from '../support/terminal';

const DEFAULT_TICKERS = ['AAPL', 'GOOGL', 'MSFT', 'AMZN', 'TSLA', 'NVDA', 'META', 'JPM', 'V', 'NFLX'];

/** The only spec that needs an untouched database. It runs first and changes nothing. */
test.describe('fresh start', () => {
  test('the API serves the seeded account', async ({ api }) => {
    expect((await api.watchlist()).map((item) => item.ticker)).toEqual(DEFAULT_TICKERS);
    expect(await api.portfolio()).toEqual({
      cash_balance: 10000,
      positions_value: 0,
      total_value: 10000,
      unrealized_pnl: 0,
      positions: [],
    });
    const history = await (await api.request.get('/api/portfolio/history')).json();
    expect(history.snapshots[0].total_value).toBe(10000);
    expect(await (await api.request.get('/api/chat')).json()).toEqual({ messages: [] });
  });

  test('shows ten default tickers and $10,000', async ({ page, terminal }) => {
    await terminal.open();
    await expect(page.getByTestId(/^watchlist-row-/)).toHaveCount(10);
    for (const ticker of DEFAULT_TICKERS) await expect(terminal.watchRow(ticker)).toBeVisible();
    await expect(terminal.cash).toContainText('$10,000.00');
    await expect(terminal.total).toContainText('$10,000.00');
    await expect(page.getByTestId(/^position-row-/)).toHaveCount(0);
    await expect(terminal.chatPanel).toBeVisible();
  });

  test('streams a price, daily change and sparkline for every ticker', async ({ terminal }) => {
    await terminal.open();
    for (const ticker of DEFAULT_TICKERS) {
      await expect(terminal.price(ticker)).toHaveText(/\d+\.\d{2}/);
      await expect(terminal.watchRow(ticker)).toContainText('%');
      await expect(terminal.watchRow(ticker).locator('canvas, svg').first()).toBeVisible();
    }
    await Promise.all(DEFAULT_TICKERS.map((ticker) => terminal.expectTicking(ticker)));
  });

  test('the main chart draws the selected ticker', async ({ terminal }) => {
    await terminal.open();
    await expect(terminal.mainChart).toHaveAttribute('data-ticker', /^[A-Z]{1,5}$/);
    await expect.poll(() => coloredPixels(terminal.mainChart)).toBeGreaterThan(20);
  });
});
