import "server-only";
import { and, eq, gt, lt } from "drizzle-orm";
import { getDb } from "./db";
import { apiCache } from "./db/schema";

export type CacheKind = "listings" | "rentals" | "rent" | "tax" | "rate";

export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
/** Expired rows are kept for a while as a fallback when a provider is down. */
const KEEP_MS = 30 * CACHE_TTL_MS;

export interface Cached<T> {
  data: T;
  fetchedAt: number;
  /** The provider failed and this is an expired copy. */
  stale: boolean;
}

/** Payloads are wrapped so "no data" (null) can be cached too. */
interface Envelope<T> {
  value: T;
}

const inFlight = new Map<string, Promise<Cached<unknown>>>();

/**
 * Return a cached provider response, fetching at most once per 24 hours.
 * Simultaneous requests for the same key share one fetch. If the fetch fails,
 * an expired copy is returned when there is one.
 */
export function cached<T>(
  kind: CacheKind,
  key: string,
  fetcher: () => Promise<T>,
): Promise<Cached<T>> {
  const id = `${kind}:${key}`;
  const running = inFlight.get(id);
  if (running) return running as Promise<Cached<T>>;
  const task = load(kind, key, fetcher).finally(() => inFlight.delete(id));
  inFlight.set(id, task);
  return task;
}

async function load<T>(
  kind: CacheKind,
  key: string,
  fetcher: () => Promise<T>,
): Promise<Cached<T>> {
  const db = await getDb();
  const now = Date.now();
  const [row] = await db
    .select()
    .from(apiCache)
    .where(and(eq(apiCache.kind, kind), eq(apiCache.key, key)));
  const previous = row?.payload as Envelope<T> | undefined;
  if (row && previous && now - row.fetchedAt < CACHE_TTL_MS) {
    return { data: previous.value, fetchedAt: row.fetchedAt, stale: false };
  }

  let data: T;
  try {
    data = await fetcher();
  } catch (error) {
    if (!row || !previous) throw error;
    console.warn(`[cache] ${kind}:${key} refresh failed, serving an expired copy`, error);
    return { data: previous.value, fetchedAt: row.fetchedAt, stale: true };
  }

  const payload: Envelope<T> = { value: data };
  await db
    .insert(apiCache)
    .values({ kind, key, payload, fetchedAt: now })
    .onConflictDoUpdate({
      target: [apiCache.kind, apiCache.key],
      set: { payload, fetchedAt: now },
    });
  await db.delete(apiCache).where(lt(apiCache.fetchedAt, now - KEEP_MS));
  return { data, fetchedAt: now, stale: false };
}

/** Every unexpired entry of one kind, keyed by cache key. */
export async function readFresh<T>(kind: CacheKind): Promise<Map<string, T>> {
  const db = await getDb();
  const rows = await db
    .select({ key: apiCache.key, payload: apiCache.payload })
    .from(apiCache)
    .where(and(eq(apiCache.kind, kind), gt(apiCache.fetchedAt, Date.now() - CACHE_TTL_MS)));
  return new Map(rows.map((r) => [r.key, (r.payload as Envelope<T>).value]));
}
