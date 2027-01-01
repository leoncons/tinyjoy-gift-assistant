import "server-only";
import sample from "@/data/mock-properties.json";
import type { Property } from "../types";
import type { ListingProvider } from "./types";

/** Seeded demo data. Addresses are invented. */
export const mockProvider: ListingProvider = {
  name: "sample",
  async search() {
    return { properties: sample as Property[], fetchedAt: Date.now(), stale: false };
  },
  async verify() {
    return {};
  },
};
