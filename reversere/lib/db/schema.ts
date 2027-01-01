import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { HoldPlan, Property, Scenario } from "../types";

/** Provider responses: listings, rental comps, rent estimates, tax records, mortgage rate. */
export const apiCache = sqliteTable(
  "api_cache",
  {
    kind: text("kind").notNull(),
    key: text("key").notNull(),
    payload: text("payload", { mode: "json" }).notNull(),
    fetchedAt: integer("fetched_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.kind, t.key] }),
    index("api_cache_fetched_at").on(t.fetchedAt),
  ],
);

export const savedDeals = sqliteTable("saved_deals", {
  id: text("id").primaryKey(),
  property: text("property", { mode: "json" }).$type<Property>().notNull(),
  scenario: text("scenario", { mode: "json" }).$type<Scenario>().notNull(),
  holdPlan: text("hold_plan", { mode: "json" }).$type<HoldPlan>().notNull(),
  savedAt: integer("saved_at").notNull(),
});
