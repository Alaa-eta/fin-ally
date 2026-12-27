"use client";

import { BaselineSeries, createChart, type IChartApi, type ISeriesApi } from "lightweight-charts";
import { useEffect, useRef } from "react";
import { chartOptions, COLORS, toChartPoint } from "@/lib/chart";
import { STARTING_CASH } from "@/lib/portfolio";
import type { Point } from "@/lib/types";

/** Total portfolio value, green above the starting cash and red below it. */
export function ValueChart({ points }: { points: Point[] }) {
  const container = useRef<HTMLDivElement>(null);
  const chart = useRef<{ api: IChartApi; series: ISeriesApi<"Baseline"> }>(null);

  useEffect(() => {
    const api = createChart(container.current!, {
      ...chartOptions,
      layout: { ...chartOptions.layout, attributionLogo: false },
    });
    const series = api.addSeries(BaselineSeries, {
      baseValue: { type: "price", price: STARTING_CASH },
      topLineColor: COLORS.up,
      topFillColor1: "rgba(53, 183, 121, 0.25)",
      topFillColor2: "rgba(53, 183, 121, 0.03)",
      bottomLineColor: COLORS.down,
      bottomFillColor1: "rgba(240, 96, 90, 0.03)",
      bottomFillColor2: "rgba(240, 96, 90, 0.25)",
      lineWidth: 2,
    });
    chart.current = { api, series };
    return () => api.remove();
  }, []);

  useEffect(() => {
    chart.current!.series.setData(points.map(toChartPoint));
    chart.current!.api.timeScale().fitContent();
  }, [points]);

  return <div ref={container} className="absolute inset-0" />;
}
