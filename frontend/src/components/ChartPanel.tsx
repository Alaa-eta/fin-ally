import { useState } from "react";
import { money, signedPercent, toneClass } from "@/lib/format";
import type { Point, PriceUpdate, WatchlistItem } from "@/lib/types";
import { EmptyState } from "./Panel";
import { PriceChart } from "./PriceChart";
import { TickerChip } from "./TickerChip";

const RANGES = [
  { label: "1 min", seconds: 60 },
  { label: "5 min", seconds: 300 },
  { label: "All", seconds: null },
];

interface ChartPanelProps {
  ticker: string | null;
  quote: PriceUpdate | WatchlistItem | undefined;
  points: Point[];
}

export function ChartPanel({ ticker, quote, points }: ChartPanelProps) {
  const [range, setRange] = useState<number | null>(null);
  return (
    <section
      aria-label="Price chart"
      data-testid="main-chart"
      data-ticker={ticker ?? ""}
      style={{ gridArea: "chart" }}
      className="flex min-h-0 min-w-0 flex-col bg-panel"
    >
      <header className="flex h-12 shrink-0 items-center gap-4 px-3">
        {ticker && (
          <h2 className="flex items-baseline gap-3 text-xl">
            <TickerChip ticker={ticker} active />
            <span className="font-semibold">{money(quote?.price)}</span>
            <span className={`text-sm font-medium ${toneClass(quote?.day_change_percent)}`}>
              {signedPercent(quote?.day_change_percent)} today
            </span>
          </h2>
        )}
        <div role="group" aria-label="Chart range" className="ml-auto flex">
          {RANGES.map(({ label, seconds }) => (
            <button
              key={label}
              type="button"
              aria-pressed={range === seconds}
              onClick={() => setRange(seconds)}
              className="border-b-2 border-transparent px-2.5 py-1 text-dim hover:text-ink aria-pressed:border-primary aria-pressed:text-ink"
            >
              {label}
            </button>
          ))}
        </div>
      </header>
      <div className="relative flex min-h-0 flex-1">
        {ticker && points.length > 0 ? (
          <PriceChart ticker={ticker} points={points} range={range} />
        ) : (
          <EmptyState>
            {ticker ? `Waiting for the first ${ticker} price.` : "Select a ticker to chart its price."}
          </EmptyState>
        )}
      </div>
    </section>
  );
}
