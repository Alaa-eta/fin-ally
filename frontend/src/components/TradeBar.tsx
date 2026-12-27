import { type FormEvent, useState } from "react";
import { money, quantity as formatQuantity } from "@/lib/format";
import type { Prices, Side, Trade } from "@/lib/types";

interface TradeBarProps {
  ticker: string;
  onTickerChange: (ticker: string) => void;
  prices: Prices;
  onTrade: (ticker: string, quantity: number, side: Side) => Promise<Trade>;
}

interface Message {
  text: string;
  failed: boolean;
}

const describe = ({ side, quantity, ticker, price }: Trade) =>
  `${side === "buy" ? "Bought" : "Sold"} ${formatQuantity(quantity)} ${ticker} at ${money(price)}`;

/** Plain decimals only: Number() alone would also accept "0x10", "1e2" and "Infinity". */
const parseShares = (text: string) => (/^(\d+\.?\d*|\.\d+)$/.test(text.trim()) ? Number(text) : NaN);

/** Market orders, filled at once. Enter buys; selling needs its own button. */
export function TradeBar({ ticker, onTickerChange, prices, onTrade }: TradeBarProps) {
  const [quantity, setQuantity] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  const shares = parseShares(quantity);
  const symbol = ticker.trim();
  const quote = prices[symbol];

  async function submit(side: Side) {
    if (!symbol || !(shares > 0)) {
      setMessage({ text: "Enter a ticker and a quantity above 0.", failed: true });
      return;
    }
    setBusy(true);
    try {
      setMessage({ text: describe(await onTrade(symbol, shares, side)), failed: false });
    } catch (reason) {
      setMessage({ text: (reason as Error).message, failed: true });
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    submit("buy");
  }

  return (
    <form
      aria-label="Order"
      onSubmit={handleSubmit}
      style={{ gridArea: "ticket" }}
      className="flex min-h-12 flex-wrap items-center gap-2 bg-raised px-3 py-2"
    >
      <input
        data-testid="trade-ticker"
        aria-label="Ticker to trade"
        placeholder="Ticker"
        value={ticker}
        onChange={(event) => onTickerChange(event.target.value.toUpperCase())}
        className="field w-20 font-semibold"
      />
      <input
        data-testid="trade-quantity"
        aria-label="Quantity"
        placeholder="Quantity"
        inputMode="decimal"
        autoComplete="off"
        value={quantity}
        onChange={(event) => setQuantity(event.target.value)}
        className="field w-24"
      />
      <button type="submit" data-testid="trade-buy" disabled={busy} className="submit w-16 border-b-2 border-up">
        Buy
      </button>
      <button
        type="button"
        data-testid="trade-sell"
        disabled={busy}
        onClick={() => submit("sell")}
        className="submit w-16 border-b-2 border-down"
      >
        Sell
      </button>
      {quote && shares > 0 && <span className="px-1 text-dim">About {money(shares * quote.price)}</span>}
      <p
        data-testid="trade-message"
        role="status"
        className={`min-w-60 flex-1 text-right empty:min-w-0 ${message?.failed ? "text-down" : "text-up"}`}
      >
        {message?.text}
      </p>
    </form>
  );
}
