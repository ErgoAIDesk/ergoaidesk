// Service worker: cache cangkang aplikasi agar dapat dibuka tanpa jaringan. Tidak menyentuh /api/ dan tidak menyimpan gambar.
// VERSION diganti otomatis dengan hash commit saat diterbitkan ke GitHub Pages (lihat .github/workflows/pages.yml),
// sehingga setiap pembaruan membuat service worker baru yang menggantikan cache lama.
const VERSION = "ergo-dev";
const SHELL = ["./", "index.html", "css/app.css", "manifest.webmanifest", "icons/icon.svg", "js/main.js", "js/auth.js", "js/auth-local.js", "js/config.js", "js/ui/auth-view.js", "js/i18n/index.js", "js/i18n/en.js", "js/i18n/en-phrases.js", "js/i18n/switch.js"];

self.addEventListener("install", (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  const heavy = url.pathname.includes("/vendor/");
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req);
    if (heavy && hit) return hit;                     // model & wasm: cache-first
    try {
      const res = await fetch(req, { cache: "no-cache" });   // selalu validasi ke server agar pembaruan Pages langsung terlihat
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch { if (hit) return hit; throw new Error("offline"); }   // lainnya: network-first
  })());
});
