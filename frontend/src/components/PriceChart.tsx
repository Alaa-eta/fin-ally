"use client";

import { AreaSeries, createChart, type IChartApi, type ISeriesApi } from "lightweight-charts";
import { useEffect, useRef } from "react";
import { chartOptions, COLORS, toChartPoint } from "@/lib/chart";
import type { Point } from "@/lib/types";

interface PriceChartProps {
  ticker: string;
  points: Point[];
  /** Seconds to show, or null for everything since the page loaded. */
  range: number | null;
}

/** Streamed prices of one ticker. */
export function PriceChart({ ticker, points, range }: PriceChartProps) {
  const container = useRef<HTMLDivElement>(null);
  const chart = useRef<{ api: IChartApi; series: ISeriesApi<"Area">; drawn: string | null }>(null);

  useEffect(() => {
    const api = createChart(container.current!, chartOptions);
    const series = api.addSeries(AreaSeries, {
      lineColor: COLORS.primary,
      topColor: "rgba(32, 157, 215, 0.22)",
      bottomColor: "rgba(32, 157, 215, 0)",
      lineWidth: 2,
    });
    chart.current = { api, series, drawn: null };
    return () => api.remove();
  }, []);

  useEffect(() => {
    const { api, series, drawn } = chart.current!;
    const last = points.at(-1);
    if (drawn !== ticker || !last) series.setData(points.map(toChartPoint));
    else series.update(toChartPoint(last));
    chart.current!.drawn = ticker;

    const from = range ? points.findIndex((point) => point.time >= last!.time - range) : 0;
    if (from > 0) api.timeScale().setVisibleLogicalRange({ from, to: points.length - 1 });
    else api.timeScale().fitContent();
  }, [ticker, points, range]);

  return <div ref={container} className="absolute inset-0" />;
}
