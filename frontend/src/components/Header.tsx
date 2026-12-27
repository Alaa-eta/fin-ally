import type { ReactNode } from "react";
import { money, signedMoney, toneClass } from "@/lib/format";
import type { ConnectionStatus, Portfolio } from "@/lib/types";

const STATUS: Record<ConnectionStatus, { label: string; dot: string }> = {
  connected: { label: "Connected", dot: "bg-up" },
  reconnecting: { label: "Reconnecting", dot: "bg-accent" },
  disconnected: { label: "Disconnected", dot: "bg-down" },
};

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-2 whitespace-nowrap">
      <dt className="text-dim">{label}</dt>
      <dd className="text-base font-medium">{children}</dd>
    </div>
  );
}

interface HeaderProps {
  portfolio: Portfolio | null;
  status: ConnectionStatus;
  chatOpen: boolean;
  onToggleChat: () => void;
}

export function Header({ portfolio, status, chatOpen, onToggleChat }: HeaderProps) {
  return (
    <header className="flex sticky top-0 z-20 min-h-12 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 lg:gap-x-7 border-b border-line bg-canvas px-3 py-1.5">
      <h1 className="text-lg font-semibold tracking-tight">
        Fin<span className="text-accent">Ally</span>
      </h1>
      <dl className="flex flex-wrap items-baseline gap-x-4 lg:gap-x-7">
        <Figure label="Total value">
          <span data-testid="total-value" className="text-xl font-semibold text-accent">
            {money(portfolio?.total_value)}
          </span>
        </Figure>
        <Figure label="Cash">
          <span data-testid="cash-balance">{money(portfolio?.cash_balance)}</span>
        </Figure>
        <Figure label="Unrealized P&L">
          <span className={toneClass(portfolio?.unrealized_pnl)}>{signedMoney(portfolio?.unrealized_pnl)}</span>
        </Figure>
      </dl>
      <div className="ml-auto flex items-center gap-4">
        <span
          data-testid="connection-status"
          data-status={status}
          role="status"
          className="flex items-center gap-2 text-dim"
        >
          <span className={`size-2 rounded-full ${STATUS[status].dot}`} />
          {STATUS[status].label}
        </span>
        <button
          type="button"
          data-testid="chat-toggle"
          aria-expanded={chatOpen}
          onClick={onToggleChat}
          className="h-8 border border-line bg-raised px-3 font-medium hover:border-primary"
        >
          {chatOpen ? "Hide assistant" : "Show assistant"}
        </button>
      </div>
    </header>
  );
}
