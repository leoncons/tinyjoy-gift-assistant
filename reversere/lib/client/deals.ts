import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { useSyncExternalStore } from "react";
import type { SavedDeal } from "../types";

/** `pending` marks a change made here that the server has not confirmed yet. */
interface DealRecord {
  id: string;
  deal: SavedDeal;
  pending: "put" | "delete" | null;
}

interface DealsDb extends DBSchema {
  deals: { key: string; value: DealRecord };
}

/**
 * Saved deals: memory for rendering, IndexedDB for offline, the server for keeps.
 * Changes apply at once and sync when the network is available.
 */
let records = new Map<string, DealRecord>();
let snapshot: { deals: SavedDeal[]; unsynced: number } = { deals: [], unsynced: 0 };
const EMPTY = snapshot;
const listeners = new Set<() => void>();
let dbPromise: Promise<IDBPDatabase<DealsDb> | null> | null = null;

function getDb() {
  dbPromise ??= openDB<DealsDb>("reversere", 1, {
    upgrade: (db) => void db.createObjectStore("deals", { keyPath: "id" }),
  }).catch(() => null); // IndexedDB blocked: deals still sync with the server.
  return dbPromise;
}

function publish() {
  const all = [...records.values()];
  snapshot = {
    deals: all
      .filter((r) => r.pending !== "delete")
      .map((r) => r.deal)
      .sort((a, b) => b.savedAt - a.savedAt),
    unsynced: all.filter((r) => r.pending).length,
  };
  listeners.forEach((notify) => notify());
}

async function write(record: DealRecord) {
  records.set(record.id, record);
  publish();
  await (await getDb())?.put("deals", record);
}

async function erase(id: string) {
  records.delete(id);
  publish();
  await (await getDb())?.delete("deals", id);
}

const urlFor = (id: string) => `/api/deals/${encodeURIComponent(id)}`;

async function push(record: DealRecord) {
  const response =
    record.pending === "delete"
      ? await fetch(urlFor(record.id), { method: "DELETE" })
      : await fetch(urlFor(record.id), {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(record.deal),
        });
  if (!response.ok) throw new Error(`Deal sync failed: HTTP ${response.status}`);
  // Skip if the deal changed again while the request was running.
  if (records.get(record.id) !== record) return;
  if (record.pending === "delete") await erase(record.id);
  else await write({ ...record, pending: null });
}

async function syncOnce() {
  for (const record of [...records.values()]) {
    if (record.pending) await push(record);
  }
  const before = records;
  const startedWith = new Map(before);
  const response = await fetch("/api/deals", { cache: "no-store" });
  if (!response.ok) throw new Error(`Deal sync failed: HTTP ${response.status}`);
  const remote = new Map(
    ((await response.json()) as SavedDeal[]).map((deal) => [deal.id, deal]),
  );
  for (const [id, deal] of remote) {
    // Leave anything edited while the list was loading.
    if (records.get(id) === startedWith.get(id) && !records.get(id)?.pending) {
      await write({ id, deal, pending: null });
    }
  }
  for (const [id, record] of startedWith) {
    if (!remote.has(id) && !record.pending && records.get(id) === record) await erase(id);
  }
}

let syncing: Promise<void> | null = null;
let syncAgain = false;

/** Push local changes, then pull the server list. Failures are retried on the next call. */
export function syncDeals(): Promise<void> {
  if (syncing) {
    syncAgain = true;
    return syncing;
  }
  syncing = syncOnce()
    .catch(() => {
      // Offline or server down. Pending flags keep the changes for next time.
      syncAgain = false;
    })
    .finally(() => {
      syncing = null;
      if (syncAgain) {
        syncAgain = false;
        void syncDeals();
      }
    });
  return syncing;
}

/** Load the offline copy, then sync. Returns a cleanup function. */
export function startDealSync(): () => void {
  const onOnline = () => void syncDeals();
  window.addEventListener("online", onOnline);
  void (async () => {
    const stored = (await (await getDb())?.getAll("deals")) ?? [];
    // Keep anything saved before the load finished.
    records = new Map([...stored.map((r) => [r.id, r] as const), ...records]);
    publish();
    await syncDeals();
  })();
  return () => window.removeEventListener("online", onOnline);
}

export async function saveDeal(deal: SavedDeal) {
  await write({ id: deal.id, deal, pending: "put" });
  await syncDeals();
}

export async function removeDeal(id: string) {
  const record = records.get(id);
  if (!record) return;
  await write({ ...record, pending: "delete" });
  await syncDeals();
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

export function useDeals() {
  return useSyncExternalStore(subscribe, () => snapshot, () => EMPTY);
}
