// Keeps a copy of the app on the phone so it opens instantly, with or without a signal.
// Each time it's opened it quietly fetches the latest files, used from the next opening on.
const CACHE = "flexcost";
const FILES = ["./", "rates.js", "pricing.js", "manifest.webmanifest", "icon-192.png", "icon-512.png"];

async function refresh() {
  const cache = await caches.open(CACHE);
  // addAll is all or nothing, so old and new files never get mixed.
  await cache.addAll(FILES.map((f) => new Request(f, { cache: "no-cache" })));
}

async function respond(request) {
  const cache = await caches.open(CACHE);
  const key = request.mode === "navigate" ? "./" : request;
  return (await cache.match(key)) || fetch(request);
}

self.addEventListener("install", (e) => e.waitUntil(refresh()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(respond(e.request));
  if (e.request.mode === "navigate") {
    // Wait for the page to finish loading its current files before replacing them.
    e.waitUntil(new Promise((done) => setTimeout(done, 3000)).then(refresh).catch(() => {}));
  }
});
