import type { TradeResult } from '../support/api';
import { expect, test } from '../support/fixtures';
import { numberIn } from '../support/terminal';

test('buying lowers cash and opens a position', async ({ api, page, terminal }) => {
  await api.prepare('AMZN', 0);
  const { cash_balance: cashBefore } = await api.portfolio();
  await terminal.open();
  await terminal.expectNumber(terminal.cash, cashBefore);
  await expect(terminal.positionRow('AMZN')).toHaveCount(0);

  const response = await terminal.trade('buy', 'AMZN', 2);
  expect(response.status()).toBe(200);
  const { trade }: TradeResult = await response.json();

  await terminal.expectNumber(terminal.cash, cashBefore - 2 * trade.price);
  await terminal.expectNumber(terminal.positionQuantity('AMZN'), 2);
  await expect(terminal.positionRow('AMZN')).toContainText(trade.price.toFixed(2));
  await expect(terminal.tile('AMZN')).toBeVisible();

  await page.reload();
  await terminal.expectNumber(terminal.positionQuantity('AMZN'), 2);
});

test('selling part, then all, raises cash and closes the position', async ({ api, terminal }) => {
  await api.prepare('GOOGL', 3);
  const { cash_balance: cashBefore } = await api.portfolio();
  await terminal.open();
  await terminal.expectNumber(terminal.positionQuantity('GOOGL'), 3);

  const partial: TradeResult = await (await terminal.trade('sell', 'GOOGL', 1.5)).json();
  const cashAfterPartial = cashBefore + 1.5 * partial.trade.price;
  await terminal.expectNumber(terminal.positionQuantity('GOOGL'), 1.5);
  await terminal.expectNumber(terminal.cash, cashAfterPartial);

  const rest: TradeResult = await (await terminal.trade('sell', 'GOOGL', 1.5)).json();
  await expect(terminal.positionRow('GOOGL')).toHaveCount(0);
  await expect(terminal.tile('GOOGL')).toHaveCount(0);
  await terminal.expectNumber(terminal.cash, cashAfterPartial + 1.5 * rest.trade.price);
});

for (const { side, reason } of [
  { side: 'buy', reason: 'insufficient cash' },
  { side: 'sell', reason: 'insufficient shares' },
] as const) {
  test(`a ${side} with ${reason} is rejected with a message`, async ({ api, terminal }) => {
    await api.prepare('TSLA', 1);
    const { cash_balance: cashBefore } = await api.portfolio();
    await terminal.open();
    await terminal.expectNumber(terminal.positionQuantity('TSLA'), 1);

    const response = await terminal.trade(side, 'TSLA', 100_000);
    expect(response.status()).toBe(400);
    await expect(terminal.tradeMessage).toContainText((await response.json()).detail);

    await terminal.expectNumber(terminal.cash, cashBefore);
    await terminal.expectNumber(terminal.positionQuantity('TSLA'), 1);
    expect(await api.quantity('TSLA')).toBe(1);
  });
}

test('a quantity that is not a plain number is refused without an order', async ({ page, terminal }) => {
  await terminal.open();
  const orders: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/api/portfolio/trade')) orders.push(request.postData()!);
  });
  await page.getByTestId('trade-ticker').fill('V');
  for (const quantity of ['', 'abc', '-5', '0', '0x10', 'Infinity']) {
    await test.step(`quantity "${quantity}"`, async () => {
      await page.getByTestId('trade-quantity').fill(quantity);
      await page.getByTestId('trade-buy').click();
      await expect(terminal.tradeMessage).toContainText('quantity above 0');
    });
  }
  expect(orders).toEqual([]);
});

test('the total value follows live prices', async ({ api, terminal }) => {
  await api.prepare('AAPL', 5);
  await terminal.open();
  await terminal.expectNumber(terminal.positionQuantity('AAPL'), 5);
  const shown = await terminal.total.innerText();
  await expect(terminal.total).not.toHaveText(shown);
  const { total_value } = await api.portfolio();
  expect(Math.abs((await numberIn(terminal.total)) - total_value)).toBeLessThan(total_value * 0.02);
});
