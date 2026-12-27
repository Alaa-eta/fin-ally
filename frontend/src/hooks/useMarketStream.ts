import { useEffect, useState } from "react";
import { extendHistory, type History } from "@/lib/history";
import type { ConnectionStatus, Prices } from "@/lib/types";

const RECREATE_DELAY_MS = 3000;

interface Market {
  prices: Prices;
  history: History;
}

/** The app's single price stream. `connections` counts successful opens, including reconnects. */
export function useMarketStream() {
  const [market, setMarket] = useState<Market>({ prices: {}, history: {} });
  const [status, setStatus] = useState<ConnectionStatus>("reconnecting");
  const [connections, setConnections] = useState(0);

  useEffect(() => {
    let source: EventSource;
    let timer: ReturnType<typeof setTimeout>;

    function connect() {
      source = new EventSource("/api/stream/prices");
      source.onopen = () => {
        setStatus("connected");
        setConnections((count) => count + 1);
      };
      source.onmessage = (event) => {
        const prices: Prices = JSON.parse(event.data);
        setMarket(({ history }) => ({ prices, history: extendHistory(history, prices) }));
      };
      source.onerror = () => {
        const closed = source.readyState === EventSource.CLOSED;
        setStatus(closed ? "disconnected" : "reconnecting");
        if (closed) timer = setTimeout(connect, RECREATE_DELAY_MS);
      };
    }

    connect();
    return () => {
      clearTimeout(timer);
      source.close();
    };
  }, []);

  return { ...market, status, connections };
}
