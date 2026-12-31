/* Mode hors connexion ADS : chargé par le service worker des notifications push.
   Un seul service worker sur le scope "/" — la logique push ci-dessous reste inchangée. */
importScripts('/offline-sw.js');

self.addEventListener("push", (event) => {
  let data = { title: "ADS Niger", body: "Nouvelle notification", url: "/dashboard", tag: "ads" };
  try { data = { ...data, ...event.data.json() }; } catch {}
  event.waitUntil(self.registration.showNotification(data.title, {
    body: data.body || "Nouvelle notification ADS", icon: "/icon-512.png", badge: "/favicon.png",
    tag: data.tag, data: { url: data.url },
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const requested = event.notification.data?.url || "/dashboard";
  const url = new URL(requested, self.location.origin);
  const destination = url.origin === self.location.origin ? url.href : `${self.location.origin}/dashboard`;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) { if (new URL(client.url).origin === self.location.origin) { await client.navigate(destination); return client.focus(); } }
    return self.clients.openWindow(destination);
  })());
});
