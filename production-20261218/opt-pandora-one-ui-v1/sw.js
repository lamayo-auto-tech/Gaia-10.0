"use strict";
const CACHE = "gaia-shell-v20-20261223-mobile2";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (ev) => {
  ev.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (ev) => {
  const req = ev.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin) return;
  if (u.pathname.startsWith("/api/") || u.pathname.startsWith("/auth/") || u.pathname.startsWith("/admin")) return;
  // Never serve stale HTML from SW cache (prevents pinning outdated &lang= stylesheet URLs)
  if (req.mode === "navigate") {
    ev.respondWith(fetch(req, { cache: "no-store" }));
  }
});
