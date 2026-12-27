import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { Workstation } from "@/components/Workstation";
import { FakeEventSource, mockApi, portfolio, position, quote } from "./fixtures";

vi.mock("@/components/PriceChart", () => ({ PriceChart: () => null }));
vi.mock("@/components/ValueChart", () => ({ ValueChart: () => null }));

const routes = {
  "GET /watchlist": { watchlist: [quote("AAPL", 100), quote("TSLA", 200)] },
  "GET /portfolio": portfolio(9000, [position("AAPL", 10, 100)]),
  "GET /portfolio/history": { snapshots: [] },
  "GET /chat": { messages: [] },
};

const calls = (mock: ReturnType<typeof mockApi>, path: string) =>
  mock.mock.calls.filter(([url, init]) => url === `/api${path}` && init?.method === "GET").length;

beforeEach(() => {
  FakeEventSource.all = [];
  vi.stubGlobal("EventSource", FakeEventSource);
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("revalues the account from streamed prices", async () => {
  mockApi(routes);
  render(<Workstation />);
  await waitFor(() => expect(screen.getByTestId("total-value")).toHaveTextContent("$10,000.00"));
  act(() => FakeEventSource.latest.send(quote("AAPL", 105), quote("TSLA", 200)));
  expect(screen.getByTestId("total-value")).toHaveTextContent("$10,050.00");
  expect(screen.getByTestId("cash-balance")).toHaveTextContent("$9,000.00");
  expect(screen.getByTestId("position-row-AAPL")).toHaveTextContent("+$50.00");
});

it("follows the stream status and recreates a closed stream", async () => {
  mockApi(routes);
  render(<Workstation />);
  const status = () => screen.getByTestId("connection-status").dataset.status;
  await screen.findByTestId("watchlist-row-AAPL");
  vi.useFakeTimers();

  act(() => FakeEventSource.latest.onopen());
  expect(status()).toBe("connected");
  act(() => FakeEventSource.latest.onerror());
  expect(status()).toBe("reconnecting");
  expect(FakeEventSource.all).toHaveLength(1);

  FakeEventSource.latest.readyState = FakeEventSource.CLOSED;
  act(() => FakeEventSource.latest.onerror());
  expect(status()).toBe("disconnected");
  act(() => vi.advanceTimersByTime(3000));
  expect(FakeEventSource.all).toHaveLength(2);
  act(() => FakeEventSource.latest.onopen());
  expect(status()).toBe("connected");
});

it("loads the selected ticker into the chart and the order bar", async () => {
  mockApi(routes);
  render(<Workstation />);
  await userEvent.click(await screen.findByTestId("watchlist-row-TSLA"));
  expect(screen.getByTestId("main-chart")).toHaveAttribute("data-ticker", "TSLA");
  expect(screen.getByTestId("trade-ticker")).toHaveValue("TSLA");
});

it("applies a trade and reloads the value history", async () => {
  const fetchMock = mockApi({
    ...routes,
    "POST /portfolio/trade": {
      trade: { id: "1", ticker: "TSLA", side: "buy", quantity: 1, price: 200, executed_at: "" },
      portfolio: portfolio(8800, [position("AAPL", 10, 100), position("TSLA", 1, 200)]),
    },
  });
  render(<Workstation />);
  await userEvent.click(await screen.findByTestId("watchlist-row-TSLA"));
  const before = calls(fetchMock, "/portfolio/history");
  await userEvent.type(screen.getByTestId("trade-quantity"), "1");
  await userEvent.click(screen.getByTestId("trade-buy"));
  expect(await screen.findByTestId("position-row-TSLA")).toBeInTheDocument();
  expect(screen.getByTestId("cash-balance")).toHaveTextContent("$8,800.00");
  expect(calls(fetchMock, "/portfolio/history")).toBe(before + 1);
});

it("adds and removes watchlist tickers through the API", async () => {
  let watchlist = [quote("AAPL", 100)];
  mockApi({
    ...routes,
    "GET /watchlist": () => ({ watchlist }),
    "POST /watchlist": () => {
      watchlist = [...watchlist, quote("PYPL", 60)];
      return { ticker: "PYPL" };
    },
    "DELETE /watchlist/PYPL": () => {
      watchlist = watchlist.slice(0, 1);
      return { ticker: "PYPL" };
    },
  });
  render(<Workstation />);
  await userEvent.type(screen.getByTestId("watchlist-input"), "PYPL{Enter}");
  await screen.findByTestId("watchlist-row-PYPL");
  await userEvent.click(screen.getByTestId("watchlist-remove-PYPL"));
  await waitFor(() => expect(screen.queryByTestId("watchlist-row-PYPL")).not.toBeInTheDocument());
});

it("loads chat history and refreshes the account after a reply", async () => {
  const fetchMock = mockApi({
    ...routes,
    "GET /chat": { messages: [{ id: "1", role: "user", content: "Earlier", actions: null, created_at: "" }] },
    "POST /chat": { message: "Mock response", trades: [], watchlist_changes: [] },
  });
  render(<Workstation />);
  expect(await screen.findByText("Earlier")).toBeInTheDocument();
  const before = calls(fetchMock, "/portfolio");
  await userEvent.type(screen.getByTestId("chat-input"), "hi{Enter}");
  expect(await screen.findByText("Mock response")).toBeInTheDocument();
  expect(calls(fetchMock, "/portfolio")).toBe(before + 1);
});

it("shows a chat failure in the panel", async () => {
  mockApi({ ...routes, "POST /chat": { status: 503, body: { detail: "OPENROUTER_API_KEY is not set" } } });
  render(<Workstation />);
  await userEvent.type(screen.getByTestId("chat-input"), "hi{Enter}");
  expect(await screen.findByRole("alert")).toHaveTextContent("OPENROUTER_API_KEY is not set");
  expect(screen.queryByTestId("chat-loading")).not.toBeInTheDocument();
});

it("collapses and reopens the chat panel", async () => {
  mockApi(routes);
  render(<Workstation />);
  expect(screen.getByTestId("chat-panel")).toBeVisible();
  await userEvent.click(screen.getByTestId("chat-toggle"));
  expect(screen.getByTestId("chat-panel")).not.toBeVisible();
  await userEvent.click(screen.getByTestId("chat-toggle"));
  expect(screen.getByTestId("chat-panel")).toBeVisible();
});

it("says so when account data cannot be loaded", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
  render(<Workstation />);
  expect((await screen.findAllByText(/Cannot reach the server/)).length).toBeGreaterThan(0);
});
