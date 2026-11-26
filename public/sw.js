// Keep the app shell and map context used by the rider alongside the saved calculation.
const CACHE = "runninglate-shell-v1";
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const html = await fetch("/", { cache: "reload" });
      const text = await html.clone().text();
      const assets = [
        ...text.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g),
      ].map((m) => m[1]);
      await cache.addAll([...assets, "/data/map.json"]);
      await cache.put("/", html);
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (
    req.method !== "GET" ||
    url.origin !== location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/bus-data/")
  )
    return;
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        try {
          const fresh = await fetch(req);
          if (fresh.ok) await cache.put("/", fresh.clone());
          return fresh;
        } catch {
          return (await cache.match("/")) ?? Response.error();
        }
      })(),
    );
    return;
  }
  if (!/^\/(assets|data\/map-streets)\/|^\/data\/map\.json$/.test(url.pathname))
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const prior = await cache.match(req);
      if (prior && url.pathname.startsWith("/assets/")) return prior;
      try {
        const fresh = await fetch(req);
        if (fresh.ok) await cache.put(req, fresh.clone());
        return fresh;
      } catch {
        return prior ?? Response.error();
      }
    })(),
  );
});
