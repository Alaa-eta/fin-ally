import { money, quantity } from "@/lib/format";
import type { ChatActions, TradeAction, WatchlistAction } from "@/lib/types";

const isFailed = (status: string) => status === "failed";

function tradeText({ side, quantity: shares, ticker, price, status, error }: TradeAction): string {
  const order = `${quantity(shares)} ${ticker}`;
  if (isFailed(status)) return `Could not ${side} ${order}: ${error}`;
  return `${side === "buy" ? "Bought" : "Sold"} ${order} at ${money(price)}`;
}

function watchlistText({ ticker, action, status, error }: WatchlistAction): string {
  if (isFailed(status)) return `Could not ${action} ${ticker}: ${error}`;
  return action === "add" ? `Added ${ticker} to the watchlist` : `Removed ${ticker} from the watchlist`;
}

function ActionRow({ status, text }: { status: string; text: string }) {
  const tone = isFailed(status) ? "border-down text-down" : "border-up text-up";
  return (
    <li data-testid="chat-action" data-status={status} className={`border-l-2 bg-raised px-2 py-1 ${tone}`}>
      {text}
    </li>
  );
}

/** What the assistant actually did, taken from the action results and not from its message. */
export function ChatActionList({ actions }: { actions: ChatActions }) {
  return (
    <ul className="mt-2 flex flex-col gap-1 empty:hidden">
      {actions.watchlist_changes.map((change, index) => (
        <ActionRow key={`watch-${index}`} status={change.status} text={watchlistText(change)} />
      ))}
      {actions.trades.map((trade, index) => (
        <ActionRow key={`trade-${index}`} status={trade.status} text={tradeText(trade)} />
      ))}
    </ul>
  );
}
