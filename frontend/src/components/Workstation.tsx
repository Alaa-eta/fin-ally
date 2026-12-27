"use client";

import { useMemo, useState } from "react";
import { useAccount } from "@/hooks/useAccount";
import { useChat } from "@/hooks/useChat";
import { useMarketStream } from "@/hooks/useMarketStream";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { revalue } from "@/lib/portfolio";
import { ChartPanel } from "./ChartPanel";
import { ChatPanel } from "./ChatPanel";
import { Header } from "./Header";
import { Heatmap } from "./Heatmap";
import { PositionsTable } from "./PositionsTable";
import { TradeBar } from "./TradeBar";
import { ValuePanel } from "./ValuePanel";
import { Watchlist } from "./Watchlist";

const NO_POINTS: never[] = [];

/** The whole screen: owns the live data and the selected ticker. */
export function Workstation() {
  const { prices, history, status, connections } = useMarketStream();
  const account = useAccount(connections);
  const chat = useChat(account.refresh);

  const wide = useMediaQuery("(min-width: 1180px)");
  const [chatChoice, setChatChoice] = useState<boolean | null>(null);
  const chatOpen = chatChoice ?? wide;

  const [picked, setPicked] = useState<string | null>(null);
  const [orderTicker, setOrderTicker] = useState<string | null>(null);

  const portfolio = useMemo(() => account.portfolio && revalue(account.portfolio, prices), [account.portfolio, prices]);
  const positions = portfolio?.positions ?? NO_POINTS;
  const watched = account.watchlist ?? NO_POINTS;

  const known = [...watched, ...positions].map((item) => item.ticker);
  const selected = picked && known.includes(picked) ? picked : (known[0] ?? null);
  const quote = selected ? (prices[selected] ?? watched.find((item) => item.ticker === selected)) : undefined;
  const timestamps = Object.values(prices).map((update) => update.timestamp);
  const now = timestamps.length > 0 ? Math.floor(Math.max(...timestamps)) : null;

  function select(ticker: string) {
    setPicked(ticker);
    setOrderTicker(ticker);
  }

  async function removeTicker(ticker: string) {
    await account.removeTicker(ticker);
    if (ticker === orderTicker) setOrderTicker(null);
  }

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:min-h-[680px]">
      <Header portfolio={portfolio} status={status} chatOpen={chatOpen} onToggleChat={() => setChatChoice(!chatOpen)} />
      {account.error && (
        <p role="alert" className="shrink-0 border-b border-down bg-raised px-3 py-1.5 text-down">
          Account data did not load. {account.error}
        </p>
      )}
      <div className="flex min-h-0 flex-1">
        <main className="workspace min-w-0 flex-1">
          <Watchlist
            items={account.watchlist}
            prices={prices}
            history={history}
            selected={selected}
            onSelect={select}
            onAdd={account.addTicker}
            onRemove={removeTicker}
          />
          <ChartPanel ticker={selected} quote={quote} points={(selected && history[selected]) || NO_POINTS} />
          <TradeBar
            ticker={orderTicker ?? selected ?? ""}
            onTickerChange={setOrderTicker}
            prices={prices}
            onTrade={account.trade}
          />
          <Heatmap positions={positions} onSelect={select} />
          <ValuePanel snapshots={account.snapshots} totalValue={portfolio?.total_value ?? null} now={now} />
          <PositionsTable positions={positions} selected={selected} onSelect={select} />
        </main>
        <ChatPanel
          open={chatOpen}
          messages={chat.messages}
          pending={chat.pending}
          error={chat.error}
          onSend={chat.send}
        />
      </div>
    </div>
  );
}
