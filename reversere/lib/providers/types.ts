import type { ListingsResponse, Property } from "../types";

export interface ListingQuery {
  state: string;
  /** Upper price bound, one of PRICE_BANDS. */
  maxPrice: number;
}

export type VerifyInput = Pick<
  Property,
  "id" | "address" | "city" | "state" | "zip" | "type" | "beds" | "baths" | "sqft"
>;

/** Fields a verification can replace. Missing keys mean "no better figure found". */
export type VerifiedFields = Partial<
  Pick<Property, "monthlyRent" | "rentSource" | "annualTax" | "taxSource" | "hoaMonthly">
>;

/** Any listing source. Add a provider by implementing this and returning it from ./index. */
export interface ListingProvider {
  readonly name: "rentcast" | "sample";
  search(query: ListingQuery): Promise<Omit<ListingsResponse, "source" | "warning"> & { stale: boolean }>;
  /** Replace estimated rent and tax with property-specific figures. */
  verify(input: VerifyInput): Promise<VerifiedFields>;
}
