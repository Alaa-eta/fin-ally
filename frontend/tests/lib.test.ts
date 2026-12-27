import { errorText } from "@/lib/api";
import { money, quantity, signedMoney, signedPercent, toneClass } from "@/lib/format";
import { appendPoint, extendHistory, valueSeries } from "@/lib/history";
import { revalue } from "@/lib/portfolio";
import { layoutTiles } from "@/lib/treemap";
import { portfolio, position, quote } from "./fixtures";

describe("revalue", () => {
  it("uses streamed prices for value, P&L, weight and total", () => {
    const live = revalue(portfolio(1000, [position("AAPL", 10, 100), position("TSLA", 5, 200)]), {
      AAPL: quote("AAPL", 110),
      TSLA: quote("TSLA", 180),
    });
    expect(live.total_value).toBe(3000);
    expect(live.unrealized_pnl).toBe(0);
    expect(live.positions[0]).toMatchObject({ market_value: 1100, unrealized_pnl: 100, weight: 0.55 });
    expect(live.positions[0].unrealized_pnl_percent).toBeCloseTo(10);
    expect(live.positions[1].unrealized_pnl).toBe(-100);
  });

  it("keeps the API price for a ticker that is not streamed", () => {
    expect(revalue(portfolio(0, [position("AAPL", 2, 100, 105)]), {}).total_value).toBe(210);
  });

  it("is just cash without positions", () => {
    expect(revalue(portfolio(10_000), {})).toEqual(portfolio(10_000));
  });
});

describe("history", () => {
  it("replaces within a second, ignores older times and caps the length", () => {
    const points = [1, 2, 3].map((time) => ({ time, value: time }));
    expect(appendPoint(points, { time: 3, value: 9 })).toEqual([...points.slice(0, 2), { time: 3, value: 9 }]);
    expect(appendPoint(points, { time: 2, value: 9 })).toBe(points);
    expect(appendPoint(points, { time: 4, value: 4 }, 3).map((point) => point.time)).toEqual([2, 3, 4]);
  });

  it("starts new tickers and drops ones no longer streamed", () => {
    const history = extendHistory({ OLD: [{ time: 1, value: 1 }] }, { AAPL: quote("AAPL", 190, { timestamp: 5.7 }) });
    expect(history).toEqual({ AAPL: [{ time: 5, value: 190 }] });
  });

  it("keeps the last snapshot per second and ends with the live value", () => {
    const snapshots = [
      { total_value: 1, recorded_at: "1970-01-01T00:00:01.100000+00:00" },
      { total_value: 2, recorded_at: "1970-01-01T00:00:01.900000+00:00" },
    ];
    expect(valueSeries(snapshots, { time: 5, value: 3 })).toEqual([
      { time: 1, value: 2 },
      { time: 5, value: 3 },
    ]);
    expect(valueSeries(snapshots, null)).toHaveLength(1);
  });
});

describe("treemap", () => {
  it("sizes tiles by market value, largest first", () => {
    const tiles = layoutTiles([position("A", 1, 100), position("B", 3, 100)]);
    expect(tiles.map((tile) => tile.position.ticker)).toEqual(["B", "A"]);
    const [large, small] = tiles.map((tile) => tile.width * tile.height);
    expect(large + small).toBeCloseTo(10_000);
    expect(large / small).toBeCloseTo(3);
  });
});

describe("format", () => {
  it("formats money, percentages and quantities", () => {
    expect(money(10000)).toBe("$10,000.00");
    expect(money(null)).toBe("–");
    expect(signedMoney(5)).toBe("+$5.00");
    expect(signedMoney(-5)).toBe("-$5.00");
    expect(signedMoney(-0.001)).toBe("$0.00");
    expect(signedPercent(0.263)).toBe("+0.26%");
    expect(quantity(0.123456)).toBe("0.123456");
  });

  it("colours by the rounded value", () => {
    expect([toneClass(1), toneClass(-1), toneClass(0.001)]).toEqual(["text-up", "text-down", "text-dim"]);
  });

  it("reads string, list and missing error details", () => {
    expect(errorText("Insufficient cash", 400)).toBe("Insufficient cash");
    expect(errorText([{ msg: "Field required" }, { msg: "Too long" }], 422)).toBe("Field required. Too long");
    expect(errorText(undefined, 500)).toContain("500");
  });
});
