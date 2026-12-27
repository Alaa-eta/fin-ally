import { useState } from "react";
import { price } from "@/lib/format";
import type { Direction } from "@/lib/types";

const FLASH: Record<Direction, string> = {
  up: "animate-flash-up",
  down: "animate-flash-down",
  flat: "",
};

/** A price that flashes green or red when it changes. The key restarts the fade on every change. */
export function FlashPrice({ ticker, value }: { ticker: string; value: number | null }) {
  const [last, setLast] = useState<{ value: number | null; direction: Direction }>({ value, direction: "flat" });

  if (value !== last.value) {
    const known = value !== null && last.value !== null;
    setLast({ value, direction: known ? (value > last.value! ? "up" : "down") : "flat" });
  }

  return (
    <span key={value} data-testid={`price-${ticker}`} className={`px-1 font-medium ${FLASH[last.direction]}`}>
      {price(value)}
    </span>
  );
}
