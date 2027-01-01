import { useSyncExternalStore } from "react";
import type { z } from "zod";

export interface PersistentStore<T> {
  get: () => T;
  set: (next: T) => void;
  use: () => T;
}

/** A small localStorage-backed store. Bad or outdated saved values fall back to the default. */
export function createPersistentStore<T>(
  key: string,
  schema: z.ZodType<T>,
  fallback: T,
): PersistentStore<T> {
  let value = fallback;
  let loaded = false;
  const listeners = new Set<() => void>();

  const get = () => {
    if (!loaded && typeof window !== "undefined") {
      loaded = true;
      try {
        const raw = window.localStorage.getItem(key);
        const parsed = raw ? schema.safeParse(JSON.parse(raw)) : null;
        if (parsed?.success) value = parsed.data;
      } catch {
        // Storage blocked or corrupt: keep the default.
      }
    }
    return value;
  };

  const set = (next: T) => {
    loaded = true;
    value = next;
    listeners.forEach((notify) => notify());
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage blocked: the value still applies for this visit.
    }
  };

  const subscribe = (notify: () => void) => {
    listeners.add(notify);
    return () => listeners.delete(notify);
  };

  return { get, set, use: () => useSyncExternalStore(subscribe, get, () => fallback) };
}
