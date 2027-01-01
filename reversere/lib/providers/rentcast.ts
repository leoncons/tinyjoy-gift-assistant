import "server-only";
import { z } from "zod";
import { cached, readFresh } from "../cache";
import { buildRentEstimator, type RentalComp } from "../rent-comps";
import { stateProfile } from "../states";
import type { Property } from "../types";
import { getJson, ProviderError } from "./http";
import type { ListingProvider, VerifiedFields, VerifyInput } from "./types";

const BASE_URL = "https://api.rentcast.io/v1";
const PAGE_SIZE = "500";
const MIN_PRICE = 25_000;
/**
 * Multi-family and apartment buildings are left out: RentCast estimates rent for
 * a single unit there, which would understate a whole building's DSCR.
 */
const PROPERTY_TYPES = "Single Family|Condo|Townhouse";

const num = z.number().nullish();
const str = z.string().nullish();

const listingSchema = z.object({
  id: z.string(),
  formattedAddress: str,
  addressLine1: str,
  addressLine2: str,
  city: str,
  state: z.string(),
  zipCode: str,
  county: str,
  propertyType: str,
  bedrooms: num,
  bathrooms: num,
  squareFootage: num,
  yearBuilt: num,
  hoa: z.object({ fee: num }).nullish(),
  price: num,
  daysOnMarket: num,
});

const recordSchema = z.object({
  hoa: z.object({ fee: num }).nullish(),
  propertyTaxes: z.record(z.string(), z.object({ total: num })).nullish(),
});

const rentSchema = z.object({ rent: num });

/** A listing before rent is attached. */
type BaseListing = Omit<Property, "monthlyRent" | "rentSource">;

/** Skip malformed records instead of failing the whole page. */
function parseList<T>(schema: z.ZodType<T>, body: unknown): T[] {
  if (!Array.isArray(body)) {
    throw new ProviderError("RentCast", null, "unexpected response shape");
  }
  return body.flatMap((item) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

export function toListings(body: unknown): BaseListing[] {
  return parseList(listingSchema, body).flatMap((item) => {
    if (!item.price || item.price < MIN_PRICE) return [];
    const profile = stateProfile(item.state);
    const street = [item.addressLine1, item.addressLine2].filter(Boolean).join(", ");
    return [
      {
        id: item.id,
        address: street || item.formattedAddress || "Address withheld",
        city: item.city ?? "",
        state: item.state,
        zip: item.zipCode ?? "",
        county: item.county ?? null,
        type: item.propertyType ?? "Unknown",
        beds: item.bedrooms ?? null,
        baths: item.bathrooms ?? null,
        sqft: item.squareFootage ?? null,
        yearBuilt: item.yearBuilt ?? null,
        daysOnMarket: item.daysOnMarket ?? null,
        price: item.price,
        hoaMonthly: item.hoa?.fee ?? 0,
        annualTax: Math.round(item.price * profile.taxRate),
        taxSource: "estimate" as const,
        annualInsurance: Math.round(item.price * profile.insuranceRate),
      },
    ];
  });
}

export function toComps(body: unknown): RentalComp[] {
  return parseList(listingSchema, body).flatMap((item) =>
    item.price
      ? [
          {
            zip: item.zipCode ?? "",
            county: item.county ?? null,
            beds: item.bedrooms ?? null,
            rent: item.price,
          },
        ]
      : [],
  );
}

interface TaxRecord {
  annualTax: number | null;
  hoaMonthly: number | null;
}

/** Most recent tax year with an amount. */
export function toTaxRecord(body: unknown): TaxRecord | null {
  const [record] = parseList(recordSchema, body);
  if (!record) return null;
  const latest = Object.entries(record.propertyTaxes ?? {})
    .filter(([, entry]) => entry.total)
    .sort(([a], [b]) => Number(b) - Number(a))[0];
  return { annualTax: latest?.[1].total ?? null, hoaMonthly: record.hoa?.fee ?? null };
}

function verifiedFields(rent: number | null | undefined, tax: TaxRecord | null | undefined) {
  const fields: VerifiedFields = {};
  if (rent) Object.assign(fields, { monthlyRent: rent, rentSource: "avm" });
  if (tax?.annualTax) Object.assign(fields, { annualTax: tax.annualTax, taxSource: "record" });
  if (tax?.hoaMonthly) fields.hoaMonthly = tax.hoaMonthly;
  return fields;
}

export function createRentcastProvider(apiKey: string): ListingProvider {
  const request = (path: string, params: Record<string, string>) => {
    const url = new URL(BASE_URL + path);
    url.search = new URLSearchParams(params).toString();
    return getJson("RentCast", url, { "X-Api-Key": apiKey });
  };

  /** RentCast answers 404 when it has no data. Cache that too, so it costs one call a day. */
  const orNull = async <T>(task: Promise<T>): Promise<T | null> => {
    try {
      return await task;
    } catch (error) {
      if (error instanceof ProviderError && error.status === 404) return null;
      throw error;
    }
  };

  return {
    name: "rentcast",

    /** Two API calls per state and price band, then nothing for 24 hours. */
    async search({ state, maxPrice }) {
      const [listings, rentals, rents, taxes] = await Promise.all([
        cached("listings", `${state}:${maxPrice}`, async () =>
          toListings(
            (await orNull(
              request("/listings/sale", {
                state,
                status: "Active",
                propertyType: PROPERTY_TYPES,
                price: `${MIN_PRICE}:${maxPrice}`,
                limit: PAGE_SIZE,
              }),
            )) ?? [],
          ),
        ),
        // Losing the comps only makes rents rougher, so it must not fail the search.
        cached("rentals", state, async () =>
          toComps(
            (await orNull(
              request("/listings/rental/long-term", {
                state,
                status: "Active",
                propertyType: PROPERTY_TYPES,
                limit: PAGE_SIZE,
              }),
            )) ?? [],
          ),
        ).catch((error) => {
          console.warn("[rentcast] rental comps unavailable", error);
          return { data: [] as RentalComp[], fetchedAt: 0, stale: true };
        }),
        readFresh<number | null>("rent"),
        readFresh<TaxRecord | null>("tax"),
      ]);

      const estimateRent = buildRentEstimator(rentals.data);
      const properties = listings.data.map((listing): Property => {
        const { rent, source } = estimateRent(listing);
        return {
          ...listing,
          monthlyRent: rent,
          rentSource: source,
          ...verifiedFields(rents.get(listing.id), taxes.get(listing.id)),
        };
      });
      return { properties, fetchedAt: listings.fetchedAt, stale: listings.stale };
    },

    /** Two API calls per property, cached for 24 hours. */
    async verify(input: VerifyInput) {
      const address = `${input.address}, ${input.city}, ${input.state}, ${input.zip}`;
      const rentParams: Record<string, string> = { address, propertyType: input.type };
      if (input.beds !== null) rentParams.bedrooms = String(input.beds);
      if (input.baths !== null) rentParams.bathrooms = String(input.baths);
      if (input.sqft !== null) rentParams.squareFootage = String(input.sqft);

      const [rent, tax] = await Promise.allSettled([
        cached("rent", input.id, async () => {
          const body = await orNull(request("/avm/rent/long-term", rentParams));
          return body === null ? null : (rentSchema.parse(body).rent ?? null);
        }),
        cached("tax", input.id, async () =>
          toTaxRecord((await orNull(request("/properties", { address }))) ?? []),
        ),
      ]);
      if (rent.status === "rejected" && tax.status === "rejected") throw rent.reason;
      return verifiedFields(
        rent.status === "fulfilled" ? rent.value.data : null,
        tax.status === "fulfilled" ? tax.value.data : null,
      );
    },
  };
}
