import "server-only";
import { z } from "zod";
import { cached } from "../cache";
import type { RateInfo } from "../types";
import { getJson, ProviderError } from "./http";

const SERIES = "MORTGAGE30US";
/** With the default +1.5% spread this gives the 7.75% planning rate. */
const DEFAULT_BASELINE = 0.0625;
const DEFAULT_SPREAD_POINTS = 1.5;

const responseSchema = z.object({
  observations: z.array(z.object({ date: z.string(), value: z.string() })),
});

/** FRED marks missing weeks with ".", so take the newest numeric value. */
export function latestObservation(body: unknown): { value: number; date: string } {
  for (const { date, value } of responseSchema.parse(body).observations) {
    const points = Number(value);
    if (Number.isFinite(points) && points > 0) return { value: points / 100, date };
  }
  throw new ProviderError("FRED", null, "no usable observation");
}

function configuredSpread(): number {
  const raw = process.env.FOREIGN_NATIONAL_SPREAD?.trim();
  const points = raw ? Number(raw) : DEFAULT_SPREAD_POINTS;
  return (Number.isFinite(points) ? points : DEFAULT_SPREAD_POINTS) / 100;
}

/** Current 30-year fixed average plus the foreign-national spread. Never throws. */
export async function getMortgageRate(): Promise<RateInfo> {
  const spread = configuredSpread();
  const apiKey = process.env.FRED_API_KEY;
  if (apiKey) {
    try {
      const { data } = await cached("rate", SERIES, async () => {
        const url = new URL("https://api.stlouisfed.org/fred/series/observations");
        url.search = new URLSearchParams({
          series_id: SERIES,
          api_key: apiKey,
          file_type: "json",
          sort_order: "desc",
          limit: "5",
        }).toString();
        return latestObservation(await getJson("FRED", url));
      });
      return {
        baseline: data.value,
        spread,
        rate: data.value + spread,
        asOf: data.date,
        source: "fred",
      };
    } catch (error) {
      console.warn("[fred] rate unavailable, using the default", error);
    }
  }
  return {
    baseline: DEFAULT_BASELINE,
    spread,
    rate: DEFAULT_BASELINE + spread,
    asOf: null,
    source: "default",
  };
}
