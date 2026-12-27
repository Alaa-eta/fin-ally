/** A ticker symbol; inverse amber marks the instrument loaded in the main chart. */
export function TickerChip({ ticker, active }: { ticker: string; active: boolean }) {
  const tone = active ? "bg-accent text-(--color-canvas)" : "text-ink";
  return <span className={`inline-block px-1.5 font-semibold ${tone}`}>{ticker}</span>;
}
