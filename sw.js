// Keeps the heavy parts on the device: the hero 3D bundle and scene, its Lottie and player, the Viper Browser 3D bundle and scene, and their posters come from this cache on every visit
// after the first. Pages go to the network first (a copy is kept for offline). Same origin only; nothing else is touched.
// VERSION is a hash of the cached files, written by i18n/build.py: a deploy that changes them installs a new worker,
// which takes over at once and deletes the old cache, so an old worker can never pin an old site.
const VERSION = "2f459a467f48";
const CACHE = "vf-3d-" + VERSION, PAGES = "vf-pages";
const ASSETS = ["js/eco.js", "js/lottie-web-5.12.2/lottie_light.min.js", "lotties/eco/eco-wide.json", "lotties/eco/eco-tall.json",
  "img/ecosystem/eco-wide.webp", "img/ecosystem/eco-tall.webp", "js/ecosystem3d.min.js", "js/three3d-chunk.js", "3d/ecosystem.glb",
  "js/devices3d.min.js", "3d/devices.glb", "img/browser/showcase.webp"]
  .map((p) => new URL(p, self.registration.scope).href);

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: "reload" }))))); // past the HTTP cache: a new VERSION must not store the old files
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== PAGES).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  if (ASSETS.includes(r.url.split(/[?#]/)[0])) {
    e.respondWith(caches.open(CACHE).then((c) => c.match(r.url).then((hit) => hit || fetch(r).then((res) => {
      if (res.ok) c.put(r.url, res.clone());
      return res;
    }))));
  } else if (r.mode === "navigate") {
    e.respondWith(fetch(r).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(PAGES).then((c) => c.put(r, copy)); }
      return res;
    }).catch(() => caches.match(r).then((hit) => hit || Response.error())));
  }
});
