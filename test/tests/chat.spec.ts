import { expect, test } from '../support/fixtures';

test('a chat trade executes and is shown inline', async ({ api, terminal }) => {
  await api.prepare('MSFT', 0);
  await terminal.open();

  const reply = await (await terminal.chat('buy 2 MSFT')).json();
  await expect(terminal.userMessages.last()).toContainText('buy 2 MSFT');
  await expect(terminal.assistantMessages.last()).toContainText(reply.message);

  const action = terminal.chatActions.last();
  await expect(action).toHaveAttribute('data-status', 'executed');
  await expect(action).toContainText('MSFT');
  await expect(action).toContainText(reply.trades[0].price.toFixed(2));
  await terminal.expectNumber(terminal.positionQuantity('MSFT'), 2);
  await terminal.expectNumber(terminal.cash, (await api.portfolio()).cash_balance);
});

test('a failing chat trade is shown as failed with its reason', async ({ api, terminal }) => {
  await api.prepare('MSFT', 0);
  const { cash_balance } = await api.portfolio();
  await terminal.open();

  const reply = await (await terminal.chat('sell 50 MSFT')).json();
  expect(reply.trades[0].status).toBe('failed');
  const action = terminal.chatActions.last();
  await expect(action).toHaveAttribute('data-status', 'failed');
  await expect(action).toContainText('MSFT');
  await expect(action).toContainText(reply.trades[0].error);
  await expect(terminal.positionRow('MSFT')).toHaveCount(0);
  await terminal.expectNumber(terminal.cash, cash_balance);
});

test('chat adds and removes a watched ticker', async ({ api, terminal }) => {
  await api.unwatch('UBER');
  await terminal.open();

  await terminal.chat('please add UBER');
  await expect(terminal.watchRow('UBER')).toBeVisible();
  await expect(terminal.chatActions.last()).toHaveAttribute('data-status', 'executed');
  await expect(terminal.chatActions.last()).toContainText('UBER');

  await terminal.chat('remove UBER');
  await expect(terminal.watchRow('UBER')).toHaveCount(0);
});

test('messages and action results survive a reload', async ({ api, terminal }) => {
  await api.prepare('MSFT', 0);
  await terminal.open();
  const question = `What is my risk? ${Date.now()}`;
  const reply = await (await terminal.chat(question)).json();
  expect(reply.message).toContain('Mock response');
  await expect(terminal.assistantMessages.last()).toContainText(reply.message);
  await terminal.chat('sell 7 MSFT');
  await expect(terminal.chatActions.last()).toHaveAttribute('data-status', 'failed');

  await terminal.open();
  await expect(terminal.userMessages.filter({ hasText: question })).toHaveCount(1);
  await expect(terminal.userMessages.last()).toContainText('sell 7 MSFT');
  await expect(terminal.chatActions.last()).toHaveAttribute('data-status', 'failed');
  await expect(terminal.chatActions.last()).toContainText('MSFT');
});

test('shows a loading indicator until the reply arrives', async ({ page, terminal }) => {
  await terminal.open();
  const release = Promise.withResolvers<void>();
  await page.route('**/api/chat', async (route) => {
    await release.promise;
    await route.continue();
  });
  const reply = terminal.chat('hello');
  await expect(terminal.chatLoading).toBeVisible();
  await expect(terminal.userMessages.last()).toContainText('hello');
  release.resolve();
  await reply;
  await expect(terminal.chatLoading).toBeHidden();
  await expect(terminal.assistantMessages.last()).toContainText('Mock response');
});

test('an unavailable assistant shows the error and chat keeps working', async ({ page, terminal }) => {
  await terminal.open();
  await page.route(
    '**/api/chat',
    (route) => route.fulfill({ status: 502, json: { detail: 'The assistant is unavailable' } }),
    { times: 1 },
  );
  await terminal.chat('hello');
  await expect(terminal.chatPanel).toContainText('The assistant is unavailable');
  await expect(terminal.chatLoading).toBeHidden();

  await terminal.chat('hello again');
  await expect(terminal.assistantMessages.last()).toContainText('Mock response');
});

test('the panel collapses and expands', async ({ page, terminal }) => {
  await terminal.open();
  await expect(terminal.chatInput).toBeVisible();
  await page.getByTestId('chat-toggle').click();
  await expect(terminal.chatInput).toBeHidden();
  await page.getByTestId('chat-toggle').click();
  await expect(terminal.chatInput).toBeVisible();
});
