import "server-only";
import type { ListingsResponse } from "../types";
import { mockProvider } from "./mock";
import { createRentcastProvider } from "./rentcast";
import type { ListingProvider, ListingQuery } from "./types";

export function isLive(): boolean {
  return Boolean(process.env.RENTCAST_API_KEY);
}

export function getListingProvider(): ListingProvider {
  const key = process.env.RENTCAST_API_KEY;
  return key ? createRentcastProvider(key) : mockProvider;
}

/** Search the active provider. If a live search fails outright, serve labelled sample data. */
export async function searchListings(query: ListingQuery): Promise<ListingsResponse> {
  const provider = getListingProvider();
  try {
    const { stale, ...result } = await provider.search(query);
    return {
      ...result,
      source: provider.name,
      warning: stale ? "Live listings are unavailable. Showing the last saved copy." : null,
    };
  } catch (error) {
    if (provider === mockProvider) throw error;
    console.error("[listings] live search failed", error);
    const { properties, fetchedAt } = await mockProvider.search(query);
    return {
      properties,
      fetchedAt,
      source: "sample",
      warning: "Live listings are unavailable. Showing sample data, not real homes.",
    };
  }
}
