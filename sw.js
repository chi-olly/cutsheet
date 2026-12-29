// Keeps the big files that never change (scanner, fonts) on the phone, so the next scan starts at once.
// Pages and code always come from the network. Raise the number when a file in vendor/ or fonts/ changes.
const KEEP = "cutsheet-files-1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("cutsheet-files-") && k !== KEEP).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || !/\/(vendor|fonts)\//.test(u.pathname)) return;
  e.respondWith((async () => {
    const box = await caches.open(KEEP).catch(() => null), had = await box?.match(u.pathname); if (had) return had;
    const r = await fetch(e.request); if (box && r.status === 200) e.waitUntil(box.put(u.pathname, r.clone()).catch(() => {})); return r;
  })());
});
