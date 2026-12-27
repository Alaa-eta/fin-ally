import { expect, type Locator, type Page, type Response } from '@playwright/test';

/** The first number in the element, ignoring currency signs and separators. */
export async function numberIn(locator: Locator): Promise<number> {
  const text = (await locator.innerText()).replace(/[$,\s]/g, '');
  return Number(text.match(/-?\d+(\.\d+)?/)?.[0] ?? NaN);
}

/** Pixels with a saturated color inside the canvases of a chart: its data, not its gray grid and labels. */
export function coloredPixels(chart: Locator): Promise<number> {
  return chart.evaluate((root) => {
    let count = 0;
    for (const canvas of root.querySelectorAll('canvas')) {
      if (!canvas.width || !canvas.height) continue;
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < data.length; i += 4) {
        const rgb = [data[i], data[i + 1], data[i + 2]];
        if (data[i + 3] > 128 && Math.max(...rgb) - Math.min(...rgb) > 60) count++;
      }
    }
    return count;
  });
}

/** The visible fill of an HTML or SVG tile as [red, green, blue]. */
export function fillColor(tile: Locator): Promise<number[]> {
  return tile.evaluate((root) => {
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    for (const element of [root, ...root.querySelectorAll('*')]) {
      const style = getComputedStyle(element);
      const isShape = element instanceof SVGGeometryElement;
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = isShape ? style.fill : style.backgroundColor;
      context.fillRect(0, 0, 1, 1);
      const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
      if (alpha > 0) return [red, green, blue];
    }
    throw new Error('The tile has no fill color');
  });
}

/** Page object for the trading terminal, built on the test ids in planning/CONTRACT.md. */
export class Terminal {
  readonly status: Locator;
  readonly cash: Locator;
  readonly total: Locator;
  readonly mainChart: Locator;
  readonly pnlChart: Locator;
  readonly heatmap: Locator;
  readonly tradeMessage: Locator;
  readonly chatPanel: Locator;
  readonly chatInput: Locator;
  readonly chatLoading: Locator;
  readonly userMessages: Locator;
  readonly assistantMessages: Locator;
  readonly chatActions: Locator;

  constructor(readonly page: Page) {
    this.status = page.getByTestId('connection-status');
    this.cash = page.getByTestId('cash-balance');
    this.total = page.getByTestId('total-value');
    this.mainChart = page.getByTestId('main-chart');
    this.pnlChart = page.getByTestId('pnl-chart');
    this.heatmap = page.getByTestId('portfolio-heatmap');
    this.tradeMessage = page.getByTestId('trade-message');
    this.chatPanel = page.getByTestId('chat-panel');
    this.chatInput = page.getByTestId('chat-input');
    this.chatLoading = page.getByTestId('chat-loading');
    this.userMessages = page.getByTestId('chat-message-user');
    this.assistantMessages = page.getByTestId('chat-message-assistant');
    this.chatActions = page.getByTestId('chat-action');
  }

  watchRow = (ticker: string) => this.page.getByTestId(`watchlist-row-${ticker}`);
  price = (ticker: string) => this.page.getByTestId(`price-${ticker}`);
  positionRow = (ticker: string) => this.page.getByTestId(`position-row-${ticker}`);
  positionQuantity = (ticker: string) => this.page.getByTestId(`position-quantity-${ticker}`);
  tile = (ticker: string) => this.page.getByTestId(`heatmap-${ticker}`);

  /** Load the page and wait until prices stream and the stored chat has been fetched. */
  async open(url = '/') {
    const chatHistory = this.page.waitForResponse(
      (r) => r.url().endsWith('/api/chat') && r.request().method() === 'GET',
    );
    await this.page.goto(url);
    await chatHistory;
    await expect(this.status).toHaveAttribute('data-status', 'connected');
  }

  async addTicker(ticker: string) {
    await this.page.getByTestId('watchlist-input').fill(ticker);
    await this.page.getByTestId('watchlist-add').click();
  }

  async removeTicker(ticker: string) {
    await this.watchRow(ticker).hover();
    await this.page.getByTestId(`watchlist-remove-${ticker}`).click();
  }

  /** Trade through the trade bar and return the server's response. */
  async trade(side: 'buy' | 'sell', ticker: string, quantity: number): Promise<Response> {
    await this.page.getByTestId('trade-ticker').fill(ticker);
    await this.page.getByTestId('trade-quantity').fill(String(quantity));
    const response = this.page.waitForResponse('**/api/portfolio/trade');
    await this.page.getByTestId(`trade-${side}`).click();
    return response;
  }

  /** Send a chat message and return the server's response. */
  async chat(message: string): Promise<Response> {
    await this.chatInput.fill(message);
    const response = this.page.waitForResponse(
      (r) => r.url().endsWith('/api/chat') && r.request().method() === 'POST',
    );
    await this.page.getByTestId('chat-send').click();
    return response;
  }

  /** The display shows `value` rounded to cents, so it is at most half a cent away. */
  async expectNumber(locator: Locator, value: number) {
    await expect
      .poll(async () => Math.abs((await numberIn(locator)) - value), { message: `expected ${value}` })
      .toBeLessThanOrEqual(0.005 + 1e-6);
  }

  /** The displayed price changes from what it is now. */
  async expectTicking(ticker: string) {
    const before = await this.price(ticker).innerText();
    await expect(this.price(ticker)).not.toHaveText(before);
  }
}
