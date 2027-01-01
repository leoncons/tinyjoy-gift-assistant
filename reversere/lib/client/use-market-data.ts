import { useCallback, useEffect, useState } from "react";
import type { AppConfig, ListingsResponse, Property } from "../types";

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? "The server did not respond. Try again.");
  }
  return response.json();
}

export function useAppConfig(): { config: AppConfig | null; failed: boolean } {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetchJson<AppConfig>("/api/config").then(setConfig, () => setFailed(true));
  }, []);
  return { config, failed };
}

/** Wait for the slider to settle before asking for a new price band. */
const SETTLE_MS = 600;

/**
 * Listings for one state and price band. Slider changes inside a band never
 * reach the network: matching runs in the browser on the loaded list.
 */
export function useListings(config: AppConfig | null, state: string, band: number) {
  // Sample data ignores both filters, so one key covers every scenario.
  const query = !config ? null : config.live ? `state=${state}&maxPrice=${band}` : "state=ALL&maxPrice=200000";
  const [loaded, setLoaded] = useState(() => new Map<string, ListingsResponse>());
  const [failure, setFailure] = useState<{ query: string; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const isLoaded = query !== null && loaded.has(query);

  useEffect(() => {
    if (query === null || isLoaded) return;
    const controller = new AbortController();
    const timer = setTimeout(
      () => {
        fetchJson<ListingsResponse>(`/api/properties?${query}`, { signal: controller.signal }).then(
          (data) => {
            setLoaded((previous) => new Map(previous).set(query, data));
            setFailure(null);
          },
          (error: Error) => {
            if (!controller.signal.aborted) setFailure({ query, message: error.message });
          },
        );
      },
      config?.live ? SETTLE_MS : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, isLoaded, attempt, config?.live]);

  const verify = useCallback(async (property: Property): Promise<Property> => {
    const { id, address, city, state, zip, type, beds, baths, sqft } = property;
    const fields = await fetchJson<Partial<Property>>("/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, address, city, state, zip, type, beds, baths, sqft }),
    });
    setLoaded((previous) => {
      const next = new Map(previous);
      for (const [key, response] of next) {
        next.set(key, {
          ...response,
          properties: response.properties.map((p) => (p.id === id ? { ...p, ...fields } : p)),
        });
      }
      return next;
    });
    return { ...property, ...fields };
  }, []);

  return {
    listings: query === null ? null : (loaded.get(query) ?? null),
    error: failure && failure.query === query ? failure.message : null,
    retry: () => {
      setFailure(null);
      setAttempt((n) => n + 1);
    },
    verify,
  };
}
