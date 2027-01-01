import type { HoldPlan, Scenario } from "./types";

export const LOAN_TERM_YEARS = 30;
export const SELLING_COST_PCT = 0.06;
/** FIRPTA: buyers generally withhold 15% of the gross price from foreign sellers. */
export const FIRPTA_WITHHOLDING_PCT = 0.15;

export const DEFAULT_SCENARIO: Scenario = {
  cash: 100_000,
  downPct: 0.25,
  closingPct: 0.04,
  reserveMonths: 6,
  annualRate: 0.0775,
  state: "ALL",
  minDscr: 1,
  opexPct: 0,
};

export const DEFAULT_HOLD_PLAN: HoldPlan = {
  years: 7,
  rentGrowth: 0.03,
  appreciation: 0.03,
  costGrowth: 0.03,
};

/**
 * Live listings are fetched in a few wide price bands, so dragging the cash
 * slider reuses a cached band instead of spending an API credit per step.
 */
export const PRICE_BANDS = [200_000, 400_000, 800_000, 1_600_000, 3_200_000];

export function priceBand(maxPrice: number): number {
  return PRICE_BANDS.find((band) => maxPrice <= band) ?? PRICE_BANDS[PRICE_BANDS.length - 1];
}
