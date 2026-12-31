const VERSION = "ads-v2";
const STATIC_CACHE = `static-${VERSION}`;
const OFFLINE_URL = "/offline.html";

const PRECACHE = [OFFLINE_URL, "/logo.png", "/icon-192.png", "/icon-512.png"];

const NEVER_CACHE = [
  "/api", "/admin", "/wallet", "/auth", "/login",
  "supabase.co", "functions", "verzapay", "ligdicash", "cinetpay", "fedapay",
];

self.addEventListener("install", (event) => {
  // Mise en cache individuelle : un fichier manquant ne fait plus échouer
  // toute l'installation du service worker (crash PWA sur mobile corrigé).
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      await Promise.allSettled(PRECACHE.map((url) => cache.add(url)));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== STATIC_CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (NEVER_CACHE.some((p) => req.url.includes(p))) return;

  // Pages : réseau d'abord, page hors-ligne en secours
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
    return;
  }

  // Fichiers statiques : cache d'abord, mise à jour en arrière-plan
  if (/\.(js|css|png|jpg|jpeg|webp|svg|woff2?)$/.test(url.pathname)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const fresh = fetch(req)
          .then((res) => { if (res.ok) cache.put(req, res.clone()); return res; })
          .catch(() => cached);
        return cached || fresh;
      })
    );
  }
});
