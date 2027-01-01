/**
 * Planning averages per state: [name, property tax rate, insurance rate, monthly rent / price].
 *
 * Approximations, used only where a listing has no record of its own: to size the
 * maximum price, to fill a missing tax bill or insurance cost, and as the last
 * resort for rent. Investor (non-homestead) tax bills often run higher.
 */
const TABLE: Record<string, [string, number, number, number]> = {
  AL: ["Alabama", 0.006, 0.0085, 0.0075],
  AK: ["Alaska", 0.0107, 0.0035, 0.0062],
  AZ: ["Arizona", 0.006, 0.0055, 0.0055],
  AR: ["Arkansas", 0.0062, 0.0105, 0.0073],
  CA: ["California", 0.0075, 0.0035, 0.0042],
  CO: ["Colorado", 0.0055, 0.0075, 0.0048],
  CT: ["Connecticut", 0.0179, 0.0045, 0.0068],
  DE: ["Delaware", 0.006, 0.0035, 0.0058],
  DC: ["District of Columbia", 0.0085, 0.003, 0.0047],
  FL: ["Florida", 0.0095, 0.0125, 0.0062],
  GA: ["Georgia", 0.009, 0.006, 0.0066],
  HI: ["Hawaii", 0.0035, 0.002, 0.0042],
  ID: ["Idaho", 0.0055, 0.004, 0.0046],
  IL: ["Illinois", 0.0207, 0.007, 0.0079],
  IN: ["Indiana", 0.012, 0.006, 0.0074],
  IA: ["Iowa", 0.0149, 0.007, 0.0067],
  KS: ["Kansas", 0.0134, 0.0115, 0.0072],
  KY: ["Kentucky", 0.008, 0.0085, 0.0069],
  LA: ["Louisiana", 0.0055, 0.014, 0.0075],
  ME: ["Maine", 0.0108, 0.003, 0.0058],
  MD: ["Maryland", 0.01, 0.004, 0.006],
  MA: ["Massachusetts", 0.0108, 0.0035, 0.0054],
  MI: ["Michigan", 0.0155, 0.006, 0.0075],
  MN: ["Minnesota", 0.0105, 0.007, 0.0058],
  MS: ["Mississippi", 0.008, 0.0125, 0.0082],
  MO: ["Missouri", 0.0095, 0.008, 0.0068],
  MT: ["Montana", 0.0075, 0.006, 0.0047],
  NE: ["Nebraska", 0.0155, 0.0125, 0.0066],
  NV: ["Nevada", 0.0055, 0.003, 0.0049],
  NH: ["New Hampshire", 0.0175, 0.0025, 0.0058],
  NJ: ["New Jersey", 0.0215, 0.003, 0.0062],
  NM: ["New Mexico", 0.0075, 0.0065, 0.006],
  NY: ["New York", 0.015, 0.004, 0.0062],
  NC: ["North Carolina", 0.0075, 0.0065, 0.0058],
  ND: ["North Dakota", 0.0098, 0.0085, 0.0058],
  OH: ["Ohio", 0.0145, 0.0055, 0.0079],
  OK: ["Oklahoma", 0.0088, 0.0185, 0.0077],
  OR: ["Oregon", 0.0088, 0.0028, 0.0047],
  PA: ["Pennsylvania", 0.0139, 0.0045, 0.0074],
  RI: ["Rhode Island", 0.0125, 0.0045, 0.0058],
  SC: ["South Carolina", 0.0135, 0.0075, 0.0065],
  SD: ["South Dakota", 0.0112, 0.009, 0.0056],
  TN: ["Tennessee", 0.0068, 0.0075, 0.0066],
  TX: ["Texas", 0.017, 0.0125, 0.0066],
  UT: ["Utah", 0.0055, 0.003, 0.0044],
  VT: ["Vermont", 0.0175, 0.0028, 0.0057],
  VA: ["Virginia", 0.0082, 0.004, 0.0056],
  WA: ["Washington", 0.0085, 0.003, 0.0043],
  WV: ["West Virginia", 0.0058, 0.0055, 0.0074],
  WI: ["Wisconsin", 0.0155, 0.0038, 0.0066],
  WY: ["Wyoming", 0.006, 0.0045, 0.0052],
};

export interface StateProfile {
  code: string;
  name: string;
  taxRate: number;
  insuranceRate: number;
  rentToPrice: number;
}

export const STATES: StateProfile[] = Object.entries(TABLE)
  .map(([code, [name, taxRate, insuranceRate, rentToPrice]]) => ({
    code,
    name,
    taxRate,
    insuranceRate,
    rentToPrice,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

const BY_CODE = new Map(STATES.map((s) => [s.code, s]));

/** Rough national averages, used when no single state is selected. */
const NATIONAL: StateProfile = {
  code: "ALL",
  name: "All states",
  taxRate: 0.011,
  insuranceRate: 0.007,
  rentToPrice: 0.0062,
};

export function stateProfile(code: string): StateProfile {
  return BY_CODE.get(code) ?? NATIONAL;
}

export function isStateCode(code: string): boolean {
  return BY_CODE.has(code);
}
