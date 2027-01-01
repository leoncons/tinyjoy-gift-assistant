import { z } from "zod";
import { PRICE_BANDS } from "./defaults";
import { isStateCode } from "./states";

const fraction = z.number().min(0).max(1);
const money = z.number().min(0).max(1e9);
const text = z.string().max(300);
const count = z.number().min(0).max(1e6).nullable();

export const propertySchema = z.object({
  id: text.min(1),
  address: text,
  city: text,
  state: z.string().length(2),
  zip: z.string().max(10),
  county: text.nullable(),
  type: text,
  beds: count,
  baths: count,
  sqft: count,
  yearBuilt: count,
  daysOnMarket: count,
  price: money,
  hoaMonthly: money,
  annualTax: money,
  taxSource: z.enum(["record", "estimate", "sample"]),
  annualInsurance: money,
  monthlyRent: money,
  rentSource: z.enum(["avm", "comps", "ratio", "sample"]),
});

export const scenarioSchema = z.object({
  cash: money,
  downPct: fraction,
  closingPct: fraction,
  reserveMonths: z.number().int().min(0).max(24),
  annualRate: fraction,
  state: z.string().refine((s) => s === "ALL" || isStateCode(s)),
  minDscr: z.number().min(0).max(5),
  opexPct: fraction,
});

const growth = z.number().min(-0.5).max(0.5);

export const holdPlanSchema = z.object({
  years: z.number().int().min(1).max(15),
  rentGrowth: growth,
  appreciation: growth,
  costGrowth: growth,
});

export const dealSchema = z.object({
  id: text.min(1),
  property: propertySchema,
  scenario: scenarioSchema,
  holdPlan: holdPlanSchema,
  savedAt: z.number().int().positive(),
});

export const verifySchema = propertySchema.pick({
  id: true, address: true, city: true, state: true, zip: true,
  type: true, beds: true, baths: true, sqft: true,
});

export const listingQuerySchema = z.object({
  state: z.string().refine((s) => s === "ALL" || isStateCode(s)),
  maxPrice: z.coerce.number().refine((n) => PRICE_BANDS.includes(n)),
});
