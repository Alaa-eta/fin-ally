import type { ChatActions, ChatMessage, Portfolio, Side, Snapshot, Trade, WatchlistItem } from "./types";

type Detail = string | { msg: string }[] | undefined;

/** Turn a FastAPI error body into one readable sentence. */
export function errorText(detail: Detail, status: number): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((item) => item.msg).join(". ");
  return `The server returned an error (${status}). Try again.`;
}

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => {
    throw new Error("Cannot reach the server. Check that FinAlly is running.");
  });
  if (!response.ok) {
    const { detail } = await response.json().catch(() => ({ detail: undefined }));
    throw new Error(errorText(detail, response.status));
  }
  return response.json();
}

export const api = {
  watchlist: () => request<{ watchlist: WatchlistItem[] }>("/watchlist"),
  addTicker: (ticker: string) => request<{ ticker: string }>("/watchlist", "POST", { ticker }),
  removeTicker: (ticker: string) => request<{ ticker: string }>(`/watchlist/${encodeURIComponent(ticker)}`, "DELETE"),
  portfolio: () => request<Portfolio>("/portfolio"),
  history: () => request<{ snapshots: Snapshot[] }>("/portfolio/history"),
  trade: (ticker: string, quantity: number, side: Side) =>
    request<{ trade: Trade; portfolio: Portfolio }>("/portfolio/trade", "POST", { ticker, quantity, side }),
  chatHistory: () => request<{ messages: ChatMessage[] }>("/chat"),
  chat: (message: string) => request<{ message: string } & ChatActions>("/chat", "POST", { message }),
};
