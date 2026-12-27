import { test as base, expect } from '../support/fixtures';
import { Proxy } from '../support/proxy';

const test = base.extend<{ line: Proxy }>({
  line: async ({ baseURL }, use) => {
    const proxy = new Proxy(baseURL!);
    await proxy.start();
    await use(proxy);
    await proxy.cut();
  },
});

test('a dropped stream reconnects by itself and prices resume', async ({ api, page, line, terminal }) => {
  await api.watch('AAPL');
  await terminal.open(line.url);
  await terminal.expectTicking('AAPL');

  await line.cut();
  await expect(terminal.status).toHaveAttribute('data-status', /^(reconnecting|disconnected)$/);
  await expect(page.getByTestId('watchlist-row-AAPL')).toBeVisible();

  await line.start();
  await expect(terminal.status).toHaveAttribute('data-status', 'connected', { timeout: 20_000 });
  await terminal.expectTicking('AAPL');
});
