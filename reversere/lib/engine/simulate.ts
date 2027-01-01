import { LOAN_TERM_YEARS, SELLING_COST_PCT } from "../defaults";
import type { HoldPlan, Property, Scenario } from "../types";
import { analyzeProperty } from "./analyze";
import { remainingBalance } from "./mortgage";

export interface HoldYear {
  year: number;
  homeValue: number;
  loanBalance: number;
  downPayment: number;
  principalPaid: number;
  appreciation: number;
  annualCashFlow: number;
  cumulativeCashFlow: number;
  /** Home value minus loan balance: what you own if you move in instead of selling. */
  moveInEquity: number;
  sellingCosts: number;
  /** Home value minus selling costs minus loan payoff. */
  netProceeds: number;
  /** Net proceeds + cash flow collected - down payment - closing costs. */
  profitIfSold: number;
}

/** Year-by-year position at the end of each year, from year 1 to the horizon. */
export function simulateHold(
  property: Property,
  scenario: Scenario,
  plan: HoldPlan,
): HoldYear[] {
  const base = analyzeProperty(property, scenario);
  const carrying = base.tax + base.insurance + base.hoa;
  const rows: HoldYear[] = [];
  let cumulativeCashFlow = 0;

  for (let year = 1; year <= plan.years; year++) {
    // Year 1 uses today's rent and costs; growth starts in year 2.
    const rent = property.monthlyRent * Math.pow(1 + plan.rentGrowth, year - 1);
    const costs = carrying * Math.pow(1 + plan.costGrowth, year - 1);
    const annualCashFlow =
      12 * (rent * (1 - scenario.opexPct) - base.principalAndInterest - costs);
    cumulativeCashFlow += annualCashFlow;

    const homeValue = property.price * Math.pow(1 + plan.appreciation, year);
    const loanBalance = remainingBalance(
      base.loan,
      scenario.annualRate,
      LOAN_TERM_YEARS,
      year * 12,
    );
    const moveInEquity = homeValue - loanBalance;
    const sellingCosts = homeValue * SELLING_COST_PCT;
    const netProceeds = moveInEquity - sellingCosts;

    rows.push({
      year,
      homeValue,
      loanBalance,
      downPayment: base.downPayment,
      principalPaid: base.loan - loanBalance,
      appreciation: homeValue - property.price,
      annualCashFlow,
      cumulativeCashFlow,
      moveInEquity,
      sellingCosts,
      netProceeds,
      profitIfSold: netProceeds + cumulativeCashFlow - base.downPayment - base.closingCosts,
    });
  }
  return rows;
}
