import { test as base, expect } from '@playwright/test';
import { Api } from './api';
import { Terminal } from './terminal';

/** Adds the API client and the page object, and fails any test whose page throws. */
export const test = base.extend<{ api: Api; terminal: Terminal }>({
  api: async ({ request, baseURL }, use) => use(new Api(request, baseURL!)),
  terminal: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
    await use(new Terminal(page));
    expect(errors, 'uncaught errors in the page').toEqual([]);
  },
});

export { expect };
