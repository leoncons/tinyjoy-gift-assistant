import { LOAN_TERM_YEARS } from "../defaults";
import type { Property, Scenario } from "../types";
import { monthlyPayment } from "./mortgage";
import type { CashAllocation } from "./reverse";

export interface Analysis extends CashAllocation {
  loan: number;
  principalAndInterest: number;
  tax: number;
  insurance: number;
  hoa: number;
  /** Principal, interest, tax, insurance and association dues, per month. */
  pitia: number;
  dscr: number;
  /** Rent minus PITIA minus the optional operating allowance. */
  netCashFlow: number;
  /** Down payment + closing + reserves. */
  cashNeeded: number;
}

export interface Match {
  property: Property;
  analysis: Analysis;
}

export const SORTS = {
  dscr: "Highest DSCR",
  cashFlow: "Highest cash flow",
  cash: "Lowest cash at close",
  priceAsc: "Lowest price",
  priceDesc: "Highest price",
} as const;
export type SortKey = keyof typeof SORTS;

export function analyzeProperty(property: Property, scenario: Scenario): Analysis {
  const downPayment = property.price * scenario.downPct;
  const closingCosts = property.price * scenario.closingPct;
  const loan = property.price - downPayment;
  const principalAndInterest = monthlyPayment(loan, scenario.annualRate, LOAN_TERM_YEARS);
  const tax = property.annualTax / 12;
  const insurance = property.annualInsurance / 12;
  const hoa = property.hoaMonthly;
  const pitia = principalAndInterest + tax + insurance + hoa;
  const reserves = pitia * scenario.reserveMonths;

  return {
    loan,
    principalAndInterest,
    tax,
    insurance,
    hoa,
    pitia,
    dscr: pitia > 0 ? property.monthlyRent / pitia : 0,
    netCashFlow: property.monthlyRent * (1 - scenario.opexPct) - pitia,
    downPayment,
    closingCosts,
    reserves,
    cashNeeded: downPayment + closingCosts + reserves,
  };
}

const COMPARATORS: Record<SortKey, (a: Match, b: Match) => number> = {
  dscr: (a, b) => b.analysis.dscr - a.analysis.dscr,
  cashFlow: (a, b) => b.analysis.netCashFlow - a.analysis.netCashFlow,
  cash: (a, b) => a.analysis.cashNeeded - b.analysis.cashNeeded,
  priceAsc: (a, b) => a.property.price - b.property.price,
  priceDesc: (a, b) => b.property.price - a.property.price,
};

export interface MatchResult {
  matches: Match[];
  /** Affordable, but below the minimum DSCR. */
  belowDscr: number;
}

/**
 * Keep properties that fit the budget and clear the minimum DSCR.
 *
 * The maximum price uses state-average tax and insurance, so a listing inside
 * the range can still need more cash than available once its own tax bill and
 * HOA are counted. Both tests must pass.
 */
export function matchProperties(
  properties: Property[],
  scenario: Scenario,
  maxPriceFor: (state: string) => number,
  sort: SortKey,
): MatchResult {
  const matches: Match[] = [];
  let belowDscr = 0;
  for (const property of properties) {
    if (scenario.state !== "ALL" && property.state !== scenario.state) continue;
    if (property.price > maxPriceFor(property.state)) continue;
    const analysis = analyzeProperty(property, scenario);
    if (analysis.cashNeeded > scenario.cash) continue;
    if (analysis.dscr < scenario.minDscr) {
      belowDscr++;
      continue;
    }
    matches.push({ property, analysis });
  }
  matches.sort(COMPARATORS[sort]);
  return { matches, belowDscr };
}
