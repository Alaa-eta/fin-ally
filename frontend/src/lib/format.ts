const moneyFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const priceFormat = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const quantityFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });

const EMPTY = "–";

/** Round to cents, without negative zero. */
export const cents = (value: number) => Math.round(value * 100) / 100 + 0;

export const money = (value: number | null | undefined) => (value == null ? EMPTY : moneyFormat.format(cents(value)));

export const price = (value: number | null | undefined) => (value == null ? EMPTY : priceFormat.format(value));

export const quantity = (value: number) => quantityFormat.format(value);

const sign = (value: number) => (cents(value) > 0 ? "+" : "");

export const signedMoney = (value: number | null | undefined) =>
  value == null ? EMPTY : `${sign(value)}${money(value)}`;

export const signedPercent = (value: number | null | undefined) =>
  value == null ? EMPTY : `${sign(value)}${priceFormat.format(cents(value))}%`;

/** Text colour for a gain, a loss or no change. */
export function toneClass(value: number | null | undefined): string {
  const rounded = cents(value ?? 0);
  if (rounded > 0) return "text-up";
  return rounded < 0 ? "text-down" : "text-dim";
}

/** Local wall-clock time for chart axes; `time` is in seconds. */
export const clock = (time: number, seconds = true) =>
  new Date(time * 1000).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: seconds ? "2-digit" : undefined,
  });
