import { expect, test } from '../support/fixtures';

test('add and remove a ticker', async ({ api, page, terminal }) => {
  await api.unwatch('PYPL');
  await terminal.open();
  await expect(terminal.watchRow('PYPL')).toHaveCount(0);

  await terminal.addTicker('pypl');
  await expect(terminal.watchRow('PYPL')).toBeVisible();
  await expect(terminal.price('PYPL')).toHaveText(/\d+\.\d{2}/);
  await terminal.expectTicking('PYPL');

  await page.reload();
  await expect(terminal.watchRow('PYPL')).toBeVisible();

  await terminal.removeTicker('PYPL');
  await expect(terminal.watchRow('PYPL')).toHaveCount(0);
  await expect.poll(async () => (await api.watchlist()).map((item) => item.ticker)).not.toContain('PYPL');
});

test('adding a watched ticker again does not duplicate it', async ({ api, page, terminal }) => {
  await api.watch('AAPL');
  await terminal.open();
  await expect(terminal.watchRow('AAPL')).toHaveCount(1);
  const response = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/api/watchlist'));
  await terminal.addTicker('AAPL');
  expect((await response).status()).toBe(409);
  await expect(page.getByTestId('watchlist')).toContainText((await (await response).json()).detail);
  await expect(terminal.watchRow('AAPL')).toHaveCount(1);
});

test('selecting a ticker changes the main chart', async ({ api, terminal }) => {
  await api.watch('NVDA');
  await api.watch('META');
  await terminal.open();
  for (const ticker of ['NVDA', 'META']) {
    await terminal.price(ticker).click();
    await expect(terminal.mainChart).toHaveAttribute('data-ticker', ticker);
    await expect(terminal.mainChart).toContainText(ticker);
  }
});

test('a held ticker keeps its live price after it is removed from the watchlist', async ({ api, terminal }) => {
  await api.prepare('INTC', 3);
  await terminal.open();
  await expect(terminal.positionRow('INTC')).toBeVisible();

  await terminal.removeTicker('INTC');
  await expect(terminal.watchRow('INTC')).toHaveCount(0);
  await expect(terminal.positionRow('INTC')).toBeVisible();

  const shown = await terminal.positionRow('INTC').innerText();
  await expect(terminal.positionRow('INTC')).not.toHaveText(shown, { useInnerText: true });
  const [first] = await api.streamEvents(1);
  await expect.poll(async () => (await api.streamEvents(1))[0].INTC.price).not.toBe(first.INTC.price);

  await api.trade('INTC', 'sell', 3);
  await expect.poll(async () => Object.keys((await api.streamEvents(1))[0])).not.toContain('INTC');
});
