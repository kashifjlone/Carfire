// Carfire minimal network-first Service Worker for per-tenant PWA installability.
// Intentionally does NOT cache /api or /admin authenticated responses.

const CACHE_NAME = "carfire-pwa-shell-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/admin")) {
    return;
  }

  // Network-first for navigation & static assets so tenant data stays fresh
  event.respondWith(fetch(request).catch(() => caches.match(request)));
});
