import { cents, signedPercent } from "@/lib/format";
import { layoutTiles, type Tile } from "@/lib/treemap";
import type { Position } from "@/lib/types";
import { EmptyState, Panel } from "./Panel";

const FULL_COLOR_PERCENT = 3;

type Pnl = "profit" | "loss" | "flat";

type Rgb = [number, number, number];

const BASE: Rgb = [13, 17, 23];
const FILL: Record<Pnl, Rgb> = {
  profit: [53, 183, 121],
  loss: [240, 96, 90],
  flat: [143, 157, 173],
};

function pnlOf(position: Position): Pnl {
  const pnl = cents(position.unrealized_pnl);
  if (pnl > 0) return "profit";
  return pnl < 0 ? "loss" : "flat";
}

/** Stronger colour for larger moves, readable under white text at every strength. */
function fill(position: Position): string {
  const strength = Math.min(Math.abs(position.unrealized_pnl_percent) / FULL_COLOR_PERCENT, 1);
  const share = 0.3 + strength * 0.3;
  const channels = FILL[pnlOf(position)].map((value, index) => Math.round(value * share + BASE[index] * (1 - share)));
  return `rgb(${channels.join(", ")})`;
}

function HeatmapTile({ tile, onSelect }: { tile: Tile; onSelect: (ticker: string) => void }) {
  const { position, left, top, width, height } = tile;
  const change = signedPercent(position.unrealized_pnl_percent);
  const weight = `${(position.weight * 100).toFixed(1)}% of holdings`;
  return (
    <button
      type="button"
      data-testid={`heatmap-${position.ticker}`}
      data-pnl={pnlOf(position)}
      title={`${position.ticker} ${change}, ${weight}`}
      onClick={() => onSelect(position.ticker)}
      style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`, background: fill(position) }}
      className="@container-size absolute overflow-hidden border border-panel text-white hover:brightness-125"
    >
      <span className="flex h-full flex-col items-center justify-center leading-tight">
        <span className="text-[clamp(10px,16cqmin,24px)] font-semibold">{position.ticker}</span>
        <span className="hidden text-[clamp(10px,10cqmin,15px)] @min-[48px]:block">{change}</span>
      </span>
    </button>
  );
}

interface HeatmapProps {
  positions: Position[];
  onSelect: (ticker: string) => void;
}

export function Heatmap({ positions, onSelect }: HeatmapProps) {
  return (
    <Panel
      title="Holdings"
      area="map"
      aside={positions.length > 0 && <span className="text-xs text-dim">Size by value, colour by P&L</span>}
    >
      <div data-testid="portfolio-heatmap" className="relative mx-2 mb-2 flex min-h-0 flex-1">
        {positions.length === 0 && (
          <EmptyState>No holdings yet. Each position you buy appears here, sized by value.</EmptyState>
        )}
        {positions.length > 0 &&
          layoutTiles(positions).map((tile) => (
            <HeatmapTile key={tile.position.ticker} tile={tile} onSelect={onSelect} />
          ))}
      </div>
    </Panel>
  );
}
