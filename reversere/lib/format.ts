const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const compact = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Adding 0 turns a rounded -0 into 0, so it never prints as "-$0". */
const whole = (value: number) => Math.round(value) + 0;

export const usd = (value: number) => dollars.format(whole(value));
export const usdCompact = (value: number) => compact.format(whole(value));
export const signedUsd = (value: number) =>
  whole(value) > 0 ? `+${usd(value)}` : usd(value);

export function percent(fraction: number, digits = 0): string {
  return `${(fraction * 100).toFixed(digits)}%`;
}

/** Rounds down, so 0.996 never reads as a break-even 1.00. */
export function dscrLabel(dscr: number): string {
  return (Math.floor(dscr * 100 + 1e-9) / 100).toFixed(2);
}

export function shortDate(value: number | string): string {
  // Date-only strings parse as UTC; format them in UTC so the day does not shift.
  const timeZone = typeof value === "string" ? "UTC" : undefined;
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone,
  });
}
