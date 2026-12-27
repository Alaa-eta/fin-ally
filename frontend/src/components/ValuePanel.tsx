import { useMemo } from "react";
import { signedMoney, signedPercent, toneClass } from "@/lib/format";
import { valueSeries } from "@/lib/history";
import { STARTING_CASH } from "@/lib/portfolio";
import type { Snapshot } from "@/lib/types";
import { EmptyState, Panel } from "./Panel";
import { ValueChart } from "./ValueChart";

interface ValuePanelProps {
  snapshots: Snapshot[];
  totalValue: number | null;
  /** Time of the latest streamed price, in seconds. */
  now: number | null;
}

export function ValuePanel({ snapshots, totalValue, now }: ValuePanelProps) {
  const points = useMemo(
    () => valueSeries(snapshots, totalValue !== null && now !== null ? { time: now, value: totalValue } : null),
    [snapshots, totalValue, now],
  );
  const gain = totalValue === null ? null : totalValue - STARTING_CASH;
  const summary = gain !== null && (
    <span className={toneClass(gain)}>
      {signedMoney(gain)} ({signedPercent((gain / STARTING_CASH) * 100)}) since start
    </span>
  );
  return (
    <Panel title="Portfolio value" area="pnl" aside={summary}>
      <div data-testid="pnl-chart" className="relative flex min-h-0 flex-1">
        {points.length > 0 ? <ValueChart points={points} /> : <EmptyState>Waiting for portfolio history.</EmptyState>}
      </div>
    </Panel>
  );
}
