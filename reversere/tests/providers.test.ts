import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildRentEstimator } from "@/lib/rent-comps";
import { getMortgageRate, latestObservation } from "@/lib/providers/fred";
import { searchListings } from "@/lib/providers";
import { createRentcastProvider, toListings, toTaxRecord } from "@/lib/providers/rentcast";
import { getDb } from "@/lib/db";
import { apiCache } from "@/lib/db/schema";

const dir = mkdtempSync(path.join(tmpdir(), "reversere-"));
process.env.DATABASE_URL = `file:${dir}/test.db`;
const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);
vi.spyOn(console, "warn").mockImplementation(() => {});
vi.spyOn(console, "error").mockImplementation(() => {});

const listing = {
  id: "1-Main-St,-Toledo,-OH-43612", addressLine1: "1 Main St", addressLine2: null, city: "Toledo",
  state: "OH", zipCode: "43612", county: "Lucas", propertyType: "Single Family", bedrooms: 3,
  bathrooms: 1, squareFootage: 1100, yearBuilt: 1950, price: 120_000, daysOnMarket: 4,
};
const rental = (price: number) => ({ ...listing, id: `r${price}`, price });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(async () => {
  await (await getDb()).delete(apiCache);
  fetchMock.mockReset();
  delete process.env.RENTCAST_API_KEY;
  delete process.env.FRED_API_KEY;
  delete process.env.FOREIGN_NATIONAL_SPREAD;
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const respond = (url: URL) => {
  switch (url.pathname) {
    case "/v1/listings/sale": return json([listing, { id: "broken" }]);
    case "/v1/listings/rental/long-term": return json([rental(1100), rental(1200), rental(1300)]);
    case "/v1/avm/rent/long-term": return json({ rent: 1250 });
    case "/v1/properties":
      return json([{ propertyTaxes: { 2023: { total: 1900 }, 2024: { total: 2100 } }, hoa: null }]);
    default: return json({}, 404);
  }
};

describe("RentCast adapter", () => {
  const provider = createRentcastProvider("test-key");
  const query = { state: "OH", maxPrice: 200_000 };

  it("maps listings, drops malformed rows and prices rent from local comps", async () => {
    fetchMock.mockImplementation(async (url: URL) => respond(url));
    const { properties } = await provider.search(query);
    expect(properties).toHaveLength(1);
    expect(properties[0]).toMatchObject({
      address: "1 Main St", price: 120_000, monthlyRent: 1200, rentSource: "comps", taxSource: "estimate",
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url.searchParams.get("price")).toBe("25000:200000");
    expect(init.headers["X-Api-Key"]).toBe("test-key");
  });

  it("spends two calls on repeated and simultaneous searches within 24 hours", async () => {
    fetchMock.mockImplementation(async (url: URL) => respond(url));
    await Promise.all([provider.search(query), provider.search(query)]);
    await provider.search(query);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("refreshes after 24 hours and serves the old copy when the refresh fails", async () => {
    fetchMock.mockImplementation(async (url: URL) => respond(url));
    await provider.search(query);
    await (await getDb()).update(apiCache).set({ fetchedAt: Date.now() - 25 * 3600_000 });
    fetchMock.mockReset().mockImplementation(async () => json({}, 500));
    const result = await provider.search(query);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.stale).toBe(true);
    expect(result.properties).toHaveLength(1);
  });

  it("keeps verified rent and tax in later searches", async () => {
    fetchMock.mockImplementation(async (url: URL) => respond(url));
    const { properties: [before] } = await provider.search(query);
    expect(await provider.verify(before)).toEqual({
      monthlyRent: 1250, rentSource: "avm", annualTax: 2100, taxSource: "record",
    });
    const { properties: [after] } = await provider.search(query);
    expect(after).toMatchObject({ monthlyRent: 1250, rentSource: "avm", annualTax: 2100 });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("treats 404 as no data and remembers it", async () => {
    fetchMock.mockImplementation(async () => json({}, 404));
    const input = { ...toListings([listing])[0] };
    expect(await provider.verify(input)).toEqual({});
    expect(await provider.verify(input)).toEqual({});
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("reads the newest tax year that has a total", () => {
    expect(toTaxRecord([{ propertyTaxes: { 2022: { total: 900 }, 2025: { total: null }, 2024: { total: 1000 } } }]))
      .toMatchObject({ annualTax: 1000 });
  });
});

describe("searchListings", () => {
  it("serves sample data without a key and never calls the network", async () => {
    const result = await searchListings({ state: "ALL", maxPrice: 200_000 });
    expect(result).toMatchObject({ source: "sample", warning: null });
    expect(result.properties.length).toBeGreaterThan(50);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("labels the fallback when the live API rejects the key", async () => {
    process.env.RENTCAST_API_KEY = "bad";
    fetchMock.mockImplementation(async () => json({}, 401));
    const result = await searchListings({ state: "OH", maxPrice: 200_000 });
    expect(result.source).toBe("sample");
    expect(result.warning).toMatch(/sample data/);
  });
});

describe("rent estimator", () => {
  const comp = (zip: string, rent: number) => ({ zip, county: "Lucas", beds: 3, rent });
  const subject = { state: "OH", zip: "43612", county: "Lucas", beds: 3, price: 100_000 };
  it("prefers ZIP, then county, then the state ratio", () => {
    const zip = [1000, 1100, 1200].map((r) => comp("43612", r));
    const county = [1500, 1600, 1700].map((r) => comp("43699", r));
    expect(buildRentEstimator([...zip, ...county])(subject)).toEqual({ rent: 1100, source: "comps" });
    expect(buildRentEstimator(county)(subject)).toEqual({ rent: 1600, source: "comps" });
    expect(buildRentEstimator([])(subject)).toEqual({ rent: 790, source: "ratio" });
  });
});

describe("FRED adapter", () => {
  it("skips missing weeks", () => {
    const latest = latestObservation({
      observations: [{ date: "2026-12-31", value: "." }, { date: "2026-12-24", value: "6.18" }],
    });
    expect(latest.date).toBe("2026-12-24");
    expect(latest.value).toBeCloseTo(0.0618, 10);
  });
  it("defaults to 7.75% without a key", async () => {
    expect((await getMortgageRate()).rate).toBeCloseTo(0.0775, 10);
  });
  it("adds the configured spread to the live baseline", async () => {
    process.env.FRED_API_KEY = "k";
    process.env.FOREIGN_NATIONAL_SPREAD = "2";
    fetchMock.mockImplementation(async () => json({ observations: [{ date: "2026-12-24", value: "6.18" }] }));
    const rate = await getMortgageRate();
    expect(rate).toMatchObject({ source: "fred", asOf: "2026-12-24" });
    expect(rate.rate).toBeCloseTo(0.0818, 10);
  });
  it("falls back when FRED is down", async () => {
    process.env.FRED_API_KEY = "k";
    fetchMock.mockRejectedValue(new TypeError("offline"));
    expect((await getMortgageRate()).source).toBe("default");
  });
});
