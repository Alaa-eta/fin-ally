import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { ChatPanel } from "@/components/ChatPanel";
import { FlashPrice } from "@/components/FlashPrice";
import { Heatmap } from "@/components/Heatmap";
import { PositionsTable } from "@/components/PositionsTable";
import { TradeBar } from "@/components/TradeBar";
import { Watchlist } from "@/components/Watchlist";
import type { ChatMessage } from "@/lib/types";
import { position, quote } from "./fixtures";

describe("FlashPrice", () => {
  it("flashes up and down on changes only", () => {
    const { rerender } = render(<FlashPrice ticker="AAPL" value={100} />);
    const cell = () => screen.getByTestId("price-AAPL");
    expect(cell().className).not.toContain("flash");
    rerender(<FlashPrice ticker="AAPL" value={101} />);
    expect(cell()).toHaveClass("animate-flash-up");
    expect(cell()).toHaveTextContent("101.00");
    rerender(<FlashPrice ticker="AAPL" value={99} />);
    expect(cell()).toHaveClass("animate-flash-down");
  });

  it("restarts the animation for each change in the same direction", () => {
    const { rerender } = render(<FlashPrice ticker="AAPL" value={100} />);
    rerender(<FlashPrice ticker="AAPL" value={101} />);
    const first = screen.getByTestId("price-AAPL");
    rerender(<FlashPrice ticker="AAPL" value={102} />);
    expect(screen.getByTestId("price-AAPL")).not.toBe(first);
  });

  it("does not flash when the first price arrives", () => {
    const { rerender } = render(<FlashPrice ticker="AAPL" value={null} />);
    rerender(<FlashPrice ticker="AAPL" value={100} />);
    expect(screen.getByTestId("price-AAPL").className).not.toContain("flash");
  });
});

describe("Watchlist", () => {
  const actions = () => ({
    onSelect: vi.fn(),
    onAdd: vi.fn().mockResolvedValue(undefined),
    onRemove: vi.fn().mockResolvedValue(undefined),
  });
  const data = { items: [quote("AAPL", 101)], prices: {}, history: {}, selected: null };

  it("prefers the streamed price and shows the day change", () => {
    render(<Watchlist {...data} {...actions()} prices={{ AAPL: quote("AAPL", 102.5) }} />);
    expect(screen.getByTestId("price-AAPL")).toHaveTextContent("102.50");
    expect(screen.getByTestId("watchlist-row-AAPL")).toHaveTextContent("+2.50%");
  });

  it("adds a ticker in upper case and clears the input", async () => {
    const props = actions();
    render(<Watchlist {...data} {...props} />);
    await userEvent.type(screen.getByTestId("watchlist-input"), "pypl{Enter}");
    expect(props.onAdd).toHaveBeenCalledWith("PYPL");
    expect(screen.getByTestId("watchlist-input")).toHaveValue("");
  });

  it("shows a rejected ticker inside the watchlist and keeps the input", async () => {
    render(
      <Watchlist {...data} {...actions()} onAdd={vi.fn().mockRejectedValue(new Error("AAPL is already watched"))} />,
    );
    await userEvent.type(screen.getByTestId("watchlist-input"), "AAPL");
    await userEvent.click(screen.getByTestId("watchlist-add"));
    expect(within(screen.getByTestId("watchlist")).getByRole("alert")).toHaveTextContent("AAPL is already watched");
    expect(screen.getByTestId("watchlist-input")).toHaveValue("AAPL");
  });

  it("removes without selecting, and selects on a row click", async () => {
    const props = actions();
    render(<Watchlist {...data} {...props} />);
    await userEvent.click(screen.getByTestId("watchlist-remove-AAPL"));
    expect(props.onRemove).toHaveBeenCalledWith("AAPL");
    expect(props.onSelect).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId("watchlist-row-AAPL"));
    expect(props.onSelect).toHaveBeenCalledWith("AAPL");
  });

  it("invites the user to add a ticker when empty", () => {
    render(<Watchlist {...data} {...actions()} items={[]} />);
    expect(screen.getByText(/Nothing on your watchlist/)).toBeInTheDocument();
  });
});

describe("TradeBar", () => {
  const trade = { id: "1", ticker: "AAPL", side: "sell" as const, quantity: 2, price: 190.5, executed_at: "" };
  const props = { ticker: "AAPL", onTickerChange: vi.fn(), prices: { AAPL: quote("AAPL", 190.5) } };

  it("estimates the cost, sends the order and reports the fill", async () => {
    const onTrade = vi.fn().mockResolvedValue(trade);
    render(<TradeBar {...props} onTrade={onTrade} />);
    await userEvent.type(screen.getByTestId("trade-quantity"), "2");
    expect(screen.getByText("About $381.00")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("trade-sell"));
    expect(onTrade).toHaveBeenCalledWith("AAPL", 2, "sell");
    expect(screen.getByTestId("trade-message")).toHaveTextContent("Sold 2 AAPL at $190.50");
  });

  it.each([
    [" 2 ", 2],
    ["1.5", 1.5],
    [".5", 0.5],
  ])("accepts quantity %j", async (text, shares) => {
    const onTrade = vi.fn().mockResolvedValue(trade);
    render(<TradeBar {...props} onTrade={onTrade} />);
    await userEvent.type(screen.getByTestId("trade-quantity"), text);
    await userEvent.click(screen.getByTestId("trade-buy"));
    expect(onTrade).toHaveBeenCalledWith("AAPL", shares, "buy");
  });

  it("shows the server's reason for a rejected trade", async () => {
    render(<TradeBar {...props} onTrade={vi.fn().mockRejectedValue(new Error("Insufficient cash"))} />);
    await userEvent.type(screen.getByTestId("trade-quantity"), "2{Enter}");
    expect(screen.getByTestId("trade-message")).toHaveTextContent("Insufficient cash");
  });

  it.each(["", "0", "-1", "abc", "0x10", "1e2", "1e400", "Infinity"])("does not send quantity %j", async (text) => {
    const onTrade = vi.fn();
    render(<TradeBar {...props} onTrade={onTrade} />);
    if (text) await userEvent.type(screen.getByTestId("trade-quantity"), text);
    await userEvent.click(screen.getByTestId("trade-buy"));
    expect(onTrade).not.toHaveBeenCalled();
    expect(screen.getByTestId("trade-message")).toHaveTextContent("quantity above 0");
  });
});

describe("holdings", () => {
  const positions = [position("AAPL", 10, 100, 110), position("TSLA", 1, 200, 150), position("V", 1, 50)];

  it("marks heatmap tiles as profit, loss or flat", () => {
    render(<Heatmap positions={positions} onSelect={vi.fn()} />);
    expect(screen.getByTestId("heatmap-AAPL")).toHaveAttribute("data-pnl", "profit");
    expect(screen.getByTestId("heatmap-TSLA")).toHaveAttribute("data-pnl", "loss");
    expect(screen.getByTestId("heatmap-V")).toHaveAttribute("data-pnl", "flat");
  });

  it("lists every position field", () => {
    render(<PositionsTable positions={positions} selected="AAPL" onSelect={vi.fn()} />);
    const cells = within(screen.getByTestId("position-row-AAPL")).getAllByRole("cell");
    const expected = ["AAPL", "10", "100.00", "110.00", "1,100.00", "100.0%", "+$100.00", "+10.00%"];
    expect(cells.map((cell) => cell.textContent)).toEqual(expected);
  });

  it("explains empty holdings", () => {
    render(<Heatmap positions={[]} onSelect={vi.fn()} />);
    render(<PositionsTable positions={[]} selected={null} onSelect={vi.fn()} />);
    expect(screen.getByText(/No holdings yet/)).toBeInTheDocument();
    expect(screen.getByText(/No open positions/)).toBeInTheDocument();
  });
});

describe("ChatPanel", () => {
  const props = { open: true, messages: [], pending: null, error: null, onSend: vi.fn().mockResolvedValue(true) };
  const reply: ChatMessage = {
    role: "assistant",
    content: "Done.",
    actions: {
      trades: [
        { ticker: "AAPL", side: "buy", quantity: 2, price: 190.5, status: "executed", error: null },
        { ticker: "TSLA", side: "buy", quantity: 900, price: null, status: "failed", error: "Insufficient cash" },
      ],
      watchlist_changes: [{ ticker: "PYPL", action: "add", status: "executed", error: null }],
    },
  };

  it("renders messages with the result of each action", () => {
    render(<ChatPanel {...props} messages={[{ role: "user", content: "Go", actions: null }, reply]} />);
    expect(screen.getByTestId("chat-message-user")).toHaveTextContent("Go");
    const actions = screen.getAllByTestId("chat-action");
    expect(actions.map((action) => [action.dataset.status, action.textContent])).toEqual([
      ["executed", "Added PYPL to the watchlist"],
      ["executed", "Bought 2 AAPL at $190.50"],
      ["failed", "Could not buy 900 TSLA: Insufficient cash"],
    ]);
  });

  it("shows the pending message and a loading state", () => {
    render(<ChatPanel {...props} pending="buy 1 AAPL" />);
    expect(screen.getByTestId("chat-loading")).toBeInTheDocument();
    expect(screen.getByTestId("chat-message-user")).toHaveTextContent("buy 1 AAPL");
    expect(screen.getByTestId("chat-send")).toBeDisabled();
  });

  it("sends on Enter and clears the draft", async () => {
    render(<ChatPanel {...props} />);
    await userEvent.type(screen.getByTestId("chat-input"), "hello{Enter}");
    expect(props.onSend).toHaveBeenCalledWith("hello");
    expect(screen.getByTestId("chat-input")).toHaveValue("");
  });

  it("restores the draft when sending fails, and shows the error", async () => {
    render(<ChatPanel {...props} error="The assistant is unavailable" onSend={vi.fn().mockResolvedValue(false)} />);
    await userEvent.type(screen.getByTestId("chat-input"), "hello");
    await userEvent.click(screen.getByTestId("chat-send"));
    expect(screen.getByTestId("chat-input")).toHaveValue("hello");
    expect(screen.getByRole("alert")).toHaveTextContent("The assistant is unavailable");
  });
});
