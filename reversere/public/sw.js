// ReverseRE service worker: opens the app offline with the last loaded listings.
// Saved deals live in IndexedDB and sync from the page, so they are not cached here.
const SHELL = "reversere-shell-v1";
const DATA = "reversere-data-v1";
const SHELL_FILES = ["/", "/manifest.json", "/icons/icon.svg", "/icons/icon-192.png"];
const DATA_PATHS = ["/api/config", "/api/properties"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(SHELL_FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("reversere-") && name !== SHELL && name !== DATA) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

// The page lists its build files after loading. Store them and drop older builds.
self.addEventListener("message", (event) => {
  if (event.data?.type !== "KEEP_OFFLINE") return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL);
      const wanted = new Set(event.data.urls);
      const stored = (await cache.keys()).map((request) => request.url);
      await cache.addAll([...wanted].filter((url) => !stored.includes(url)));
      for (const url of stored) {
        if (url.includes("/_next/static/") && !wanted.has(url)) await cache.delete(url);
      }
    })(),
  );
});

async function networkFirst(request, cacheName, cacheKey = request) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(cacheKey, response.clone());
    return response;
  } catch (error) {
    const saved = await cache.match(cacheKey);
    if (saved) return saved;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(SHELL);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    if (url.pathname === "/") event.respondWith(networkFirst(request, SHELL, "/"));
  } else if (url.pathname.startsWith("/_next/static/") || SHELL_FILES.includes(url.pathname)) {
    event.respondWith(cacheFirst(request));
  } else if (DATA_PATHS.includes(url.pathname)) {
    event.respondWith(networkFirst(request, DATA));
  }
});
