import type { Point } from "@/lib/types";

const WIDTH = 100;
const HEIGHT = 28;
const WINDOW = 300;

function path(points: Point[]): string {
  const values = points.map((point) => point.value);
  const low = Math.min(...values);
  const range = Math.max(...values) - low || 1;
  return values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * WIDTH;
      const y = HEIGHT - 2 - ((value - low) / range) * (HEIGHT - 4);
      return `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join("");
}

/** The last five minutes of streamed prices, coloured by their net move. */
export function Sparkline({ points }: { points: Point[] }) {
  const recent = points.slice(-WINDOW);
  if (recent.length < 2) return <span />;
  const rising = recent.at(-1)!.value >= recent[0].value;
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden
      className={`h-7 w-full ${rising ? "text-up" : "text-down"}`}
    >
      <path
        d={path(recent)}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
