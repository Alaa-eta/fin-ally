import { hierarchy, treemap } from "d3-hierarchy";
import type { Position } from "./types";

export interface Tile {
  position: Position;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The panel is roughly twice as wide as it is tall; tiles are positioned in percent of it. */
const ASPECT = 2;

/** Squarified tiles, largest first, with areas proportional to market value. */
export function layoutTiles(positions: Position[]): Tile[] {
  const root = hierarchy<{ children?: Position[] } | Position>({ children: positions })
    .sum((node) => ("market_value" in node ? node.market_value : 0))
    .sort((a, b) => b.value! - a.value!);
  return treemap<{ children?: Position[] } | Position>()
    .size([100 * ASPECT, 100])(root)
    .leaves()
    .map(({ data, x0, x1, y0, y1 }) => ({
      position: data as Position,
      left: x0 / ASPECT,
      top: y0,
      width: (x1 - x0) / ASPECT,
      height: y1 - y0,
    }));
}
