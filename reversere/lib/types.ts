/** Where a figure came from, so the UI never presents an estimate as a fact. */
export type RentSource = "avm" | "comps" | "ratio" | "sample";
export type TaxSource = "record" | "estimate" | "sample";

export interface Property {
  id: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  county: string | null;
  type: string;
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  yearBuilt: number | null;
  daysOnMarket: number | null;
  price: number;
  hoaMonthly: number;
  annualTax: number;
  taxSource: TaxSource;
  annualInsurance: number;
  monthlyRent: number;
  rentSource: RentSource;
}

/** Every percentage is stored as a fraction: 25% is 0.25. */
export interface Scenario {
  cash: number;
  downPct: number;
  closingPct: number;
  reserveMonths: number;
  annualRate: number;
  /** Two-letter state code, or "ALL" (sample data only). */
  state: string;
  minDscr: number;
  /** Vacancy, management and repairs as a share of rent. Affects cash flow, never DSCR. */
  opexPct: number;
}

export interface HoldPlan {
  years: number;
  rentGrowth: number;
  appreciation: number;
  /** Annual growth in tax, insurance and HOA. */
  costGrowth: number;
}

export interface SavedDeal {
  id: string;
  property: Property;
  scenario: Scenario;
  holdPlan: HoldPlan;
  savedAt: number;
}

export interface ListingsResponse {
  source: "rentcast" | "sample";
  properties: Property[];
  fetchedAt: number;
  /** Set when live data failed and older or sample data is shown instead. */
  warning: string | null;
}

export interface RateInfo {
  baseline: number;
  spread: number;
  rate: number;
  asOf: string | null;
  source: "fred" | "default";
}

export interface AppConfig {
  live: boolean;
  rate: RateInfo;
}
