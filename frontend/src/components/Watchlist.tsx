import { type FormEvent, useState } from "react";
import { signedPercent, toneClass } from "@/lib/format";
import type { History } from "@/lib/history";
import type { Prices, WatchlistItem } from "@/lib/types";
import { FlashPrice } from "./FlashPrice";
import { EmptyState, Panel } from "./Panel";
import { Sparkline } from "./Sparkline";
import { TickerChip } from "./TickerChip";

interface WatchlistProps {
  items: WatchlistItem[] | null;
  prices: Prices;
  history: History;
  selected: string | null;
  onSelect: (ticker: string) => void;
  onAdd: (ticker: string) => Promise<void>;
  onRemove: (ticker: string) => Promise<void>;
}

const COLUMNS = "grid grid-cols-[4rem_minmax(0,1fr)_4.25rem_3.75rem_1.75rem] items-center";

/** Labels lined up with the price and change columns of the rows. */
function ColumnLabels() {
  return (
    <span className="-mr-3 flex pr-7 text-right text-dim">
      <span className="w-17 pr-1">Price</span>
      <span className="w-15">Day</span>
    </span>
  );
}

export function Watchlist({ items, prices, history, selected, onSelect, onAdd, onRemove }: WatchlistProps) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function attempt(work: Promise<void>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await work;
      return true;
    } catch (reason) {
      setError((reason as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await attempt(onAdd(draft.trim()))) setDraft("");
  }

  return (
    <Panel title="Watchlist" area="watch" aside={<ColumnLabels />}>
      <div data-testid="watchlist" className="flex min-h-0 flex-1 flex-col">
        <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {items?.length === 0 && (
            <EmptyState>Nothing on your watchlist. Add a ticker below to stream its price.</EmptyState>
          )}
          {items?.map((item) => {
            const live = prices[item.ticker] ?? item;
            return (
              <li
                key={item.ticker}
                data-testid={`watchlist-row-${item.ticker}`}
                onClick={() => onSelect(item.ticker)}
                className={`${COLUMNS} max-h-14 min-h-9 flex-1 cursor-pointer border-t border-raised pl-1.5 hover:bg-raised ${
                  item.ticker === selected ? "bg-raised" : ""
                }`}
              >
                <button type="button" aria-pressed={item.ticker === selected} className="justify-self-start text-left">
                  <TickerChip ticker={item.ticker} active={item.ticker === selected} />
                </button>
                <Sparkline points={history[item.ticker] ?? []} />
                <span className="text-right">
                  <FlashPrice ticker={item.ticker} value={live.price} />
                </span>
                <span className={`text-right ${toneClass(live.day_change_percent)}`}>
                  {signedPercent(live.day_change_percent)}
                </span>
                <button
                  type="button"
                  data-testid={`watchlist-remove-${item.ticker}`}
                  aria-label={`Remove ${item.ticker} from watchlist`}
                  disabled={busy}
                  onClick={(event) => {
                    event.stopPropagation();
                    attempt(onRemove(item.ticker));
                  }}
                  className="grid h-7 place-items-center text-dim hover:text-down"
                >
                  <svg viewBox="0 0 10 10" className="size-2.5" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                    <path d="M1 1l8 8M9 1l-8 8" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
        <form onSubmit={submit} className="shrink-0 border-t border-line p-2">
          <div className="flex gap-2">
            <input
              data-testid="watchlist-input"
              aria-label="Ticker to add"
              placeholder="Ticker, e.g. PYPL"
              value={draft}
              onChange={(event) => setDraft(event.target.value.toUpperCase())}
              className="field min-w-0 flex-1"
            />
            <button type="submit" data-testid="watchlist-add" disabled={busy || !draft.trim()} className="submit">
              Add
            </button>
          </div>
          {error && (
            <p role="alert" className="pt-1.5 text-down">
              {error}
            </p>
          )}
        </form>
      </div>
    </Panel>
  );
}
