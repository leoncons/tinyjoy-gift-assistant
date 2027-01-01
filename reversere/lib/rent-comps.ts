import type { RentSource } from "./types";
import { stateProfile } from "./states";

export interface RentalComp {
  zip: string;
  county: string | null;
  beds: number | null;
  rent: number;
}

interface Subject {
  state: string;
  zip: string;
  county: string | null;
  beds: number | null;
  price: number;
}

const MIN_COMPS = 3;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Build a rent estimator from one batch of active rental listings.
 *
 * Uses the median asking rent for the same bedroom count in the same ZIP, then
 * the same county. Statewide medians are skipped on purpose: they would credit
 * a cheap house with an average-area rent and inflate its DSCR. Without local
 * comps the estimate falls back to the state's rent-to-price ratio.
 */
export function buildRentEstimator(comps: RentalComp[]) {
  const groups = new Map<string, number[]>();
  const add = (key: string, rent: number) => {
    const list = groups.get(key);
    if (list) list.push(rent);
    else groups.set(key, [rent]);
  };
  for (const comp of comps) {
    if (comp.beds === null || comp.rent <= 0) continue;
    add(`zip:${comp.zip}:${comp.beds}`, comp.rent);
    if (comp.county) add(`county:${comp.county}:${comp.beds}`, comp.rent);
  }

  return (subject: Subject): { rent: number; source: RentSource } => {
    if (subject.beds !== null) {
      for (const key of [
        `zip:${subject.zip}:${subject.beds}`,
        `county:${subject.county}:${subject.beds}`,
      ]) {
        const rents = groups.get(key);
        if (rents && rents.length >= MIN_COMPS) {
          return { rent: Math.round(median(rents)), source: "comps" };
        }
      }
    }
    return {
      rent: Math.round(subject.price * stateProfile(subject.state).rentToPrice),
      source: "ratio",
    };
  };
}
