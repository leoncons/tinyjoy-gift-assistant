import { describe, expect, it } from "vitest";
import mock from "@/data/mock-properties.json";
import { DEFAULT_HOLD_PLAN, DEFAULT_SCENARIO, priceBand } from "@/lib/defaults";
import { analyzeProperty, matchProperties } from "@/lib/engine/analyze";
import { monthlyPayment, remainingBalance } from "@/lib/engine/mortgage";
import { solveMaxPrice } from "@/lib/engine/reverse";
import { simulateHold } from "@/lib/engine/simulate";
import { stateProfile } from "@/lib/states";
import type { Property, Scenario } from "@/lib/types";

const house: Property = {
  id: "t1", address: "1 Test St", city: "Cleveland", state: "OH", zip: "44105", county: "Cuyahoga",
  type: "Single Family", beds: 3, baths: 1, sqft: 1200, yearBuilt: 1950, daysOnMarket: 5,
  price: 200_000, hoaMonthly: 50, annualTax: 2_400, taxSource: "record",
  annualInsurance: 1_200, monthlyRent: 1_700, rentSource: "avm",
};
const scenario: Scenario = { ...DEFAULT_SCENARIO };

describe("mortgage", () => {
  it("matches published payment figures", () => {
    // $150,000 at 7.75% for 30 years: $1,074.62 a month.
    expect(monthlyPayment(150_000, 0.0775, 30)).toBeCloseTo(1074.62, 2);
    // $100,000 at 6%: the textbook $599.55.
    expect(monthlyPayment(100_000, 0.06, 30)).toBeCloseTo(599.55, 2);
  });
  it("handles a zero rate", () => {
    expect(monthlyPayment(360_000, 0, 30)).toBeCloseTo(1000, 8);
    expect(remainingBalance(360_000, 0, 30, 180)).toBeCloseTo(180_000, 6);
  });
  it("agrees with a month-by-month amortization", () => {
    const pay = monthlyPayment(150_000, 0.0775, 30);
    let balance = 150_000;
    for (let m = 1; m <= 360; m++) {
      balance = balance * (1 + 0.0775 / 12) - pay;
      if (m % 60 === 0) expect(remainingBalance(150_000, 0.0775, 30, m)).toBeCloseTo(balance, 4);
    }
    expect(balance).toBeCloseTo(0, 4);
  });
});

describe("solveMaxPrice", () => {
  const rates = { taxRate: 0.0145, insuranceRate: 0.0055 };

  it("spends exactly the available cash across every input combination", () => {
    for (const cash of [50_000, 137_500, 500_000])
      for (const downPct of [0.2, 0.25, 0.4])
        for (const reserveMonths of [0, 6, 12])
          for (const annualRate of [0, 0.0775, 0.12])
            for (const hoaMonthly of [0, 300]) {
              const r = solveMaxPrice(
                { cash, downPct, closingPct: 0.04, reserveMonths, annualRate },
                { ...rates, hoaMonthly },
              );
              expect(r.downPayment + r.closingCosts + r.reserves).toBeCloseTo(cash, 4);
            }
  });
  it("reduces to cash / (down + closing) without reserves", () => {
    const r = solveMaxPrice({ ...scenario, cash: 100_000, reserveMonths: 0 }, rates);
    expect(r.maxPrice).toBeCloseTo(100_000 / 0.29, 6);
  });
  it("agrees with the forward calculation", () => {
    const r = solveMaxPrice(scenario, rates);
    const a = analyzeProperty(
      { ...house, price: r.maxPrice, hoaMonthly: 0, annualTax: r.maxPrice * 0.0145, annualInsurance: r.maxPrice * 0.0055 },
      scenario,
    );
    expect(a.cashNeeded).toBeCloseTo(scenario.cash, 4);
    expect(a.pitia).toBeCloseTo(r.pitia, 6);
  });
  it("returns zero when HOA reserves exceed the cash", () => {
    const r = solveMaxPrice({ ...scenario, cash: 1_000 }, { ...rates, hoaMonthly: 500 });
    expect(r).toMatchObject({ maxPrice: 0, pitia: 0, reserves: 0 });
  });
});

describe("analyzeProperty", () => {
  it("breaks down PITIA, DSCR and cash at close", () => {
    const a = analyzeProperty(house, scenario);
    expect(a.loan).toBe(150_000);
    expect(a.pitia).toBeCloseTo(1074.62 + 200 + 100 + 50, 2);
    expect(a.dscr).toBeCloseTo(1700 / 1424.62, 4);
    expect(a.netCashFlow).toBeCloseTo(1700 - 1424.62, 2);
    expect(a.cashNeeded).toBeCloseTo(50_000 + 8_000 + 6 * 1424.62, 1);
  });
  it("applies operating costs to cash flow but not DSCR", () => {
    const plain = analyzeProperty(house, scenario);
    const loaded = analyzeProperty(house, { ...scenario, opexPct: 0.2 });
    expect(loaded.dscr).toBe(plain.dscr);
    expect(plain.netCashFlow - loaded.netCashFlow).toBeCloseTo(340, 6);
  });
});

describe("matchProperties", () => {
  const properties = mock as Property[];
  const run = (s: Scenario) =>
    matchProperties(properties, s, (code) => solveMaxPrice(s, stateProfile(code)).maxPrice, "dscr");

  it("returns only affordable properties at or above the minimum DSCR, best first", () => {
    const { matches } = run(scenario);
    expect(matches.length).toBeGreaterThan(5);
    for (const { property, analysis } of matches) {
      expect(analysis.dscr).toBeGreaterThanOrEqual(1);
      expect(analysis.cashNeeded).toBeLessThanOrEqual(scenario.cash);
      expect(property.price).toBeLessThanOrEqual(solveMaxPrice(scenario, stateProfile(property.state)).maxPrice);
    }
    const dscrs = matches.map((m) => m.analysis.dscr);
    expect(dscrs).toEqual([...dscrs].sort((a, b) => b - a));
  });
  it("moves shortfall properties into the feed when the minimum drops", () => {
    const strict = run(scenario);
    const loose = run({ ...scenario, minDscr: 0.5 });
    expect(strict.belowDscr).toBeGreaterThan(0);
    expect(loose.matches.length).toBe(strict.matches.length + strict.belowDscr - loose.belowDscr);
  });
  it("filters by state", () => {
    const { matches } = run({ ...scenario, state: "OH" });
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.every((m) => m.property.state === "OH")).toBe(true);
  });
  it("keeps a property at exactly the minimum DSCR", () => {
    const { pitia } = analyzeProperty(house, scenario);
    const { matches } = matchProperties([{ ...house, monthlyRent: pitia }], scenario, () => 1e9, "dscr");
    expect(matches).toHaveLength(1);
  });
});

describe("simulateHold", () => {
  const rows = simulateHold(house, scenario, { ...DEFAULT_HOLD_PLAN, years: 15 });

  it("splits move-in equity into down payment, paydown and appreciation", () => {
    expect(rows).toHaveLength(15);
    for (const r of rows) {
      expect(r.downPayment + r.principalPaid + r.appreciation).toBeCloseTo(r.moveInEquity, 6);
      expect(r.netProceeds).toBeCloseTo(r.homeValue * 0.94 - r.loanBalance, 6);
    }
  });
  it("starts from today's cash flow and accumulates it", () => {
    expect(rows[0].annualCashFlow).toBeCloseTo(12 * analyzeProperty(house, scenario).netCashFlow, 6);
    const total = rows.reduce((sum, r) => sum + r.annualCashFlow, 0);
    expect(rows[14].cumulativeCashFlow).toBeCloseTo(total, 6);
  });
  it("holds P&I flat while rent and carrying costs grow", () => {
    const year3 = rows[2].annualCashFlow;
    expect(year3).toBeCloseTo(12 * (1700 * 1.03 ** 2 - 1074.6184 - 350 * 1.03 ** 2), 1);
  });
  it("shows a loss when selling early with no growth", () => {
    const [first] = simulateHold({ ...house, monthlyRent: 1_400 }, scenario, {
      years: 1, rentGrowth: 0, appreciation: 0, costGrowth: 0,
    });
    expect(first.profitIfSold).toBeLessThan(0);
  });
});

describe("priceBand", () => {
  it("groups nearby budgets so sliders reuse one cached fetch", () => {
    expect(priceBand(210_000)).toBe(400_000);
    expect(priceBand(399_999)).toBe(400_000);
    expect(priceBand(9_000_000)).toBe(3_200_000);
  });
});
