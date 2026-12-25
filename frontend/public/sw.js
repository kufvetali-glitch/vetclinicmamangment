/* Offline app shell: every same-origin GET (except /api) is cached as it is fetched,
   served network-first, and navigations fall back to the cached index so the app
   opens without internet after its first load. Data lives in IndexedDB, not here. */
const CACHE = "vetpro-shell-v4";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/", "/manifest.webmanifest", "/icon-192.png"].map((u) => new Request(u, { cache: "reload" })))).catch(() => null));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api")) return;
  if (url.pathname.includes("__emergent")) return; // platform tooling
  e.respondWith(
    // a page load always asks the server, so a new version shows the first time the app opens after a deploy
    (req.mode === "navigate" ? fetch(req, { cache: "no-cache" }) : fetch(req))
      .then((res) => {
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req.mode === "navigate" ? "/" : req, copy));
        }
        return res;
      })
      .catch(async () => {
        if (req.mode === "navigate") return (await caches.match("/")) || Response.error();
        // exact URL first, then the same file under another cache-busting query
        return (await caches.match(req)) || (await caches.match(req, { ignoreSearch: true })) || Response.error();
      }),
  );
});
