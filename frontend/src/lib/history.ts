import type { Point, Prices, Snapshot } from "./types";

/** One point per second: an hour of prices per ticker. */
export const MAX_POINTS = 3600;

export type History = Record<string, Point[]>;

/** Add a point, replacing the last one within the same second and ignoring older times. */
export function appendPoint(points: Point[], point: Point, max = MAX_POINTS): Point[] {
  const last = points.at(-1);
  if (last && point.time < last.time) return points;
  const kept = last?.time === point.time ? points.slice(0, -1) : points;
  return [...kept, point].slice(-max);
}

/** Extend each streamed ticker's history; tickers no longer streamed are dropped. */
export function extendHistory(history: History, prices: Prices): History {
  return Object.fromEntries(
    Object.values(prices).map(({ ticker, price, timestamp }) => [
      ticker,
      appendPoint(history[ticker] ?? [], { time: Math.floor(timestamp), value: price }),
    ]),
  );
}

/** Portfolio snapshots as chart points, ending with the live total. */
export function valueSeries(snapshots: Snapshot[], live: Point | null): Point[] {
  const points: Point[] = [];
  for (const { total_value, recorded_at } of snapshots) {
    const time = Math.floor(Date.parse(recorded_at) / 1000);
    if (points.at(-1)?.time === time) points.pop();
    points.push({ time, value: total_value });
  }
  return live ? appendPoint(points, live) : points;
}
