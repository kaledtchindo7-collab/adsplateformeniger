const registration = await navigator.serviceWorker.register("/sw.js");
const permission = await Notification.requestPermission();
if (permission === "granted") {
  const token = await getToken(messaging, {
    vapidKey: "TA_CLE_VAPID",
    serviceWorkerRegistration: registration,
  });
  // enregistre `token` en base, lié à l'utilisateur
}
