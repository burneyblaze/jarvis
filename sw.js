/* J.A.R.V.I.S. service worker: lets the installed app open without a connection.
   Our own files are network-first, so a new deploy shows up on the next launch.
   AI, weather, news and other live requests are never intercepted or stored. */
const CACHE = "jarvis-v1";
const SHELL = ["/", "/manifest.webmanifest", "/jarvis-logo.png", "/icons/icon-192.png"];
const CDN_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com", "fastly.jsdelivr.net"];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL.map(url => new Request(url, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith("jarvis-") && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin === location.origin) {
    const path = url.pathname === "/index.html" ? "/" : url.pathname;
    if (SHELL.includes(path)) event.respondWith(networkFirst(event, path));
  } else if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(cacheFirst(event));
  }
});

async function networkFirst(event, key) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(event.request);
    // Skip redirects and errors so a login page never replaces the saved app.
    if (res.ok && !res.redirected) event.waitUntil(cache.put(key, res.clone()));
    return res;
  } catch (err) {
    const saved = await cache.match(key);
    if (saved) return saved;
    throw err;
  }
}

async function cacheFirst(event) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(event.request.url);
  if (saved) return saved;
  // Ask with CORS so failures are visible and never get cached.
  const res = await fetch(event.request.url, { mode: "cors", credentials: "omit" });
  if (res.ok) event.waitUntil(cache.put(event.request.url, res.clone()));
  return res;
}
