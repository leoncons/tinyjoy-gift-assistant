import { LOAN_TERM_YEARS } from "../defaults";
import type { Scenario } from "../types";
import { paymentFactor } from "./mortgage";

export interface CarryRates {
  /** Annual property tax as a share of price. */
  taxRate: number;
  /** Annual insurance as a share of price. */
  insuranceRate: number;
  hoaMonthly?: number;
}

export interface CashAllocation {
  downPayment: number;
  closingCosts: number;
  reserves: number;
}

export interface MaxPriceResult extends CashAllocation {
  maxPrice: number;
  pitia: number;
}

type CashTerms = Pick<
  Scenario,
  "cash" | "downPct" | "closingPct" | "reserveMonths" | "annualRate"
>;

/**
 * Solve C = P * (down + closing) + months * PITIA(P) for P.
 *
 * PITIA is linear in price, PITIA(P) = P * k + HOA, where
 * k = (1 - down) * paymentFactor + (tax + insurance) / 12. So the answer is exact:
 * P = (C - months * HOA) / (down + closing + months * k)
 */
export function solveMaxPrice(terms: CashTerms, rates: CarryRates): MaxPriceResult {
  const { cash, downPct, closingPct, reserveMonths, annualRate } = terms;
  const hoa = rates.hoaMonthly ?? 0;
  const k =
    (1 - downPct) * paymentFactor(annualRate, LOAN_TERM_YEARS) +
    (rates.taxRate + rates.insuranceRate) / 12;
  const perDollar = downPct + closingPct + reserveMonths * k;
  const spendable = cash - reserveMonths * hoa;
  const maxPrice = perDollar > 0 && spendable > 0 ? spendable / perDollar : 0;
  const pitia = maxPrice > 0 ? maxPrice * k + hoa : 0;

  return {
    maxPrice,
    pitia,
    downPayment: maxPrice * downPct,
    closingCosts: maxPrice * closingPct,
    reserves: reserveMonths * pitia,
  };
}
