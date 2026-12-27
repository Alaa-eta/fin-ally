import { price, quantity, signedMoney, signedPercent, toneClass } from "@/lib/format";
import type { Position } from "@/lib/types";
import { EmptyState, Panel } from "./Panel";
import { TickerChip } from "./TickerChip";

const COLUMNS = ["Ticker", "Quantity", "Avg cost", "Price", "Value", "Weight", "Unrealized P&L", "Change"];

interface PositionsTableProps {
  positions: Position[];
  selected: string | null;
  onSelect: (ticker: string) => void;
}

function PositionRow({ position, active, onSelect }: { position: Position; active: boolean; onSelect: () => void }) {
  const { ticker } = position;
  return (
    <tr
      data-testid={`position-row-${ticker}`}
      onClick={onSelect}
      className="cursor-pointer border-t border-raised text-right hover:bg-raised [&>td]:px-3 [&>td]:py-1"
    >
      <td className="text-left">
        <button type="button" className="-ml-1.5">
          <TickerChip ticker={ticker} active={active} />
        </button>
      </td>
      <td data-testid={`position-quantity-${ticker}`}>{quantity(position.quantity)}</td>
      <td>{price(position.avg_cost)}</td>
      <td>{price(position.current_price)}</td>
      <td>{price(position.market_value)}</td>
      <td>{(position.weight * 100).toFixed(1)}%</td>
      <td className={toneClass(position.unrealized_pnl)}>{signedMoney(position.unrealized_pnl)}</td>
      <td className={toneClass(position.unrealized_pnl_percent)}>{signedPercent(position.unrealized_pnl_percent)}</td>
    </tr>
  );
}

export function PositionsTable({ positions, selected, onSelect }: PositionsTableProps) {
  return (
    <Panel title="Positions" area="positions">
      <div data-testid="positions-table" className="flex min-h-0 flex-1 overflow-auto">
        {positions.length === 0 ? (
          <EmptyState>No open positions. Buy shares with the order bar or ask the assistant.</EmptyState>
        ) : (
          <table className="h-fit w-full whitespace-nowrap">
            <thead className="sticky top-0 bg-panel text-right text-dim">
              <tr>
                {COLUMNS.map((label) => (
                  <th key={label} scope="col" className="px-3 pb-1 font-normal first:text-left">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {positions.map((position) => (
                <PositionRow
                  key={position.ticker}
                  position={position}
                  active={position.ticker === selected}
                  onSelect={() => onSelect(position.ticker)}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Panel>
  );
}
