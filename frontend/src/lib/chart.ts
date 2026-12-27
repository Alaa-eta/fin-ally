import { ColorType, type DeepPartial, LineStyle, type TimeChartOptions, type UTCTimestamp } from "lightweight-charts";
import { clock, price } from "./format";
import type { Point } from "./types";

/** Canvas cannot read CSS variables; these match the theme in globals.css. */
export const COLORS = {
  panel: "#131a22",
  grid: "#1d2631",
  line: "#2b3643",
  dim: "#8f9dad",
  accent: "#ecad0a",
  primary: "#209dd7",
  up: "#35b779",
  down: "#f0605a",
};

const crosshairLine = { color: COLORS.dim, labelBackgroundColor: COLORS.line, style: LineStyle.Dotted };

/** Shared look of the price and P&L charts. Ranges are set by buttons, so drag and wheel stay with the page. */
export const chartOptions: DeepPartial<TimeChartOptions> = {
  autoSize: true,
  handleScroll: false,
  handleScale: false,
  layout: {
    background: { type: ColorType.Solid, color: COLORS.panel },
    textColor: COLORS.dim,
    fontFamily: '"IBM Plex Sans Condensed", "Arial Narrow", sans-serif',
    fontSize: 12,
  },
  grid: { vertLines: { color: COLORS.grid }, horzLines: { color: COLORS.grid } },
  crosshair: { vertLine: crosshairLine, horzLine: crosshairLine },
  rightPriceScale: { borderVisible: false },
  timeScale: {
    borderVisible: false,
    timeVisible: true,
    minBarSpacing: 0.05,
    tickMarkFormatter: (time: UTCTimestamp) => clock(time),
  },
  localization: { priceFormatter: price, timeFormatter: (time: UTCTimestamp) => clock(time) },
};

export const toChartPoint = ({ time, value }: Point) => ({ time: time as UTCTimestamp, value });
