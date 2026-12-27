import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Portfolio, Side, Snapshot, WatchlistItem } from "@/lib/types";

const HISTORY_INTERVAL_MS = 30_000;

/** Watchlist, portfolio and value history from the API, reloaded on every stream connection. */
export function useAccount(connections: number) {
  const [watchlist, setWatchlist] = useState<WatchlistItem[] | null>(null);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback((work: Promise<unknown>) => {
    return work.then(
      () => setError(null),
      (reason: Error) => setError(reason.message),
    );
  }, []);

  const fetchWatchlist = useCallback(() => api.watchlist().then((body) => setWatchlist(body.watchlist)), []);
  const fetchHistory = useCallback(() => api.history().then((body) => setSnapshots(body.snapshots)), []);
  const refresh = useCallback(
    () => load(Promise.all([fetchWatchlist(), api.portfolio().then(setPortfolio), fetchHistory()])),
    [load, fetchWatchlist, fetchHistory],
  );

  useEffect(() => {
    refresh();
  }, [refresh, connections]);

  useEffect(() => {
    const timer = setInterval(() => load(fetchHistory()), HISTORY_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [load, fetchHistory]);

  /** The actions below reject with a readable error for the calling component to show. */
  async function addTicker(ticker: string) {
    await api.addTicker(ticker);
    await load(fetchWatchlist());
  }

  async function removeTicker(ticker: string) {
    await api.removeTicker(ticker);
    await load(fetchWatchlist());
  }

  async function trade(ticker: string, quantity: number, side: Side) {
    const result = await api.trade(ticker, quantity, side);
    setPortfolio(result.portfolio);
    load(fetchHistory());
    return result.trade;
  }

  return { watchlist, portfolio, snapshots, error, refresh, addTicker, removeTicker, trade };
}
