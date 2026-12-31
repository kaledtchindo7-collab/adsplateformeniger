/* Mode hors connexion ADS. Charge par le service worker existant (notifications). */
const PAGES = 'ads-pages-v1';
const FICHIERS = 'ads-fichiers-v1';
const SECOURS = '/offline.html';

// Seules ces pages publiques sont gardees sur le telephone.
// Chemins alignes sur les routes reelles de l'application (src/routes/) :
// accueil, vitrine, boutiques, fiches produits et evenements.
// Portefeuille, profil, admin et connexion ne sont JAMAIS enregistres.
const estPublique = (p) =>
  p === '/' ||
  p === '/store' ||
  p === '/evenements' ||
  p.startsWith('/store/') ||
  p.startsWith('/boutique/') ||
  p.startsWith('/produits/');

async function limiter(nom, max) {
  const cache = await caches.open(nom);
  const cles = (await cache.keys()).filter((r) => !r.url.endsWith(SECOURS));
  await Promise.all(cles.slice(0, Math.max(0, cles.length - max)).map((r) => cache.delete(r)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(PAGES).then((c) => c.add(SECOURS)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const noms = await caches.keys();
    await Promise.all(noms
      .filter((n) => n.startsWith('ads-') && n !== PAGES && n !== FICHIERS)
      .map((n) => caches.delete(n)));
  })());
});

self.addEventListener('fetch', (event) => {
  const requete = event.request;
  if (requete.method !== 'GET') return; // paiements et envois : toujours en ligne
  const url = new URL(requete.url);
  const memeSite = url.origin === self.location.origin;

  // Pages : reseau d'abord, copie enregistree si pas de connexion
  if (requete.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(PAGES);
      try {
        const reponse = await fetch(requete);
        if (reponse.ok && !reponse.redirected && estPublique(url.pathname)) {
          event.waitUntil(cache.put(reponse, reponse.clone()).then(() => limiter(PAGES, 30)));
        }
        return reponse;
      } catch {
        return (await cache.match(requete)) || (await cache.match(SECOURS)) || Response.error();
      }
    })());
    return;
  }

  // Code, styles, polices et images publiques : copie d'abord
  const statique = memeSite && /^\/(assets|icons)\//.test(url.pathname);
  const imagePublique = requete.destination === 'image' &&
    (memeSite || url.pathname.startsWith('/storage/v1/object/public/'));
  if (!statique && !imagePublique) return; // API et donnees privees : jamais en cache

  event.respondWith((async () => {
    const cache = await caches.open(FICHIERS);
    const copie = await cache.match(requete);
    if (copie) return copie;
    const reponse = await fetch(requete);
    if (reponse.ok || reponse.type === 'opaque') {
      event.waitUntil(cache.put(reponse, reponse.clone()).then(() => limiter(FICHIERS, 120)));
    }
    return reponse;
  })());
});
