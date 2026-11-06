import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Bell, Loader2, Volume2, Vibrate } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { getPushConfiguration, savePushSubscription, deletePushSubscription, testPushNotification } from "@/lib/push.functions";
import { getNotificationPreferences, playNotificationSound } from "@/lib/notification-preferences";

export const Route = createFileRoute("/_authenticated/parametres")({
  head: () => ({ meta: [{ title: "Paramètres et notifications — ADS Niger" }, { name: "description", content: "Réglez les notifications, sons et vibrations de votre compte ADS." }, { property: "og:title", content: "Paramètres et notifications — ADS Niger" }, { property: "og:description", content: "Préférences de notifications ADS Niger." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const [preferences, setPreferences] = useState({ sound: true, vibration: true });
  const [push, setPush] = useState(false);
  const [status, setStatus] = useState("Vérification…");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setPreferences(getNotificationPreferences());
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) { setStatus("Indisponible sur ce navigateur"); return; }
    navigator.serviceWorker.getRegistration("/").then(async (registration) => {
      const subscription = registration ? await registration.pushManager.getSubscription() : null;
      setPush(!!subscription); setStatus(Notification.permission === "denied" ? "Bloquées dans les réglages du navigateur" : subscription ? "Activées sur ce téléphone" : "Désactivées sur ce téléphone");
    }).catch(() => setStatus("Désactivées sur ce téléphone"));
  }, []);
  function updatePreference(key: "sound" | "vibration", value: boolean) {
    const next = { ...preferences, [key]: value }; setPreferences(next);
    localStorage.setItem("ads-notification-preferences", JSON.stringify(next));
  }
  async function togglePush() {
    if (busy) return; setBusy(true);
    try {
      if (!window.isSecureContext || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) throw new Error("Sur iPhone, ajoutez ADS à l’écran d’accueil puis ouvrez l’application.");
      if (push) {
        const registration = await navigator.serviceWorker.getRegistration("/");
        const subscription = registration ? await registration.pushManager.getSubscription() : null;
        if (subscription) { await deletePushSubscription({ data: { endpoint: subscription.endpoint } }); await subscription.unsubscribe(); }
        setPush(false); setStatus("Désactivées sur ce téléphone"); return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Autorisez les notifications dans les réglages du navigateur");
      const config = await getPushConfiguration();
      if (!config.configured || !config.publicKey) throw new Error("Notifications non configurées");
      const registration = await navigator.serviceWorker.register("/ads-messaging-sw.js", { scope: "/" });
      if (!registration.active) await new Promise<void>((resolve, reject) => {
        const worker = registration.installing ?? registration.waiting;
        if (!worker) { resolve(); return; }
        const timeout = window.setTimeout(() => reject(new Error("Réessayez l’activation")), 15000);
        worker.addEventListener("statechange", () => { if (worker.state === "activated") { clearTimeout(timeout); resolve(); } });
      });
      const padded = config.publicKey.replace(/-/g, "+").replace(/_/g, "/");
      const key = Uint8Array.from(atob(padded + "=".repeat((4 - padded.length % 4) % 4)), (character) => character.charCodeAt(0));
      const subscription = await registration.pushManager.getSubscription() ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      const json = subscription.toJSON();
      await savePushSubscription({ data: { endpoint: subscription.endpoint, p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "", appareil: navigator.userAgent.slice(0, 200) } });
      setPush(true); setStatus("Activées sur ce téléphone"); toast.success("Notifications activées");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Activation impossible"); }
    finally { setBusy(false); }
  }
  async function testPush() { setBusy(true); try { await testPushNotification(); toast.success("Test envoyé au téléphone"); } catch (error) { toast.error(error instanceof Error ? error.message : "Test impossible"); } finally { setBusy(false); } }
  return <div className="max-w-2xl mx-auto px-4 py-6 pb-24">
    <Button asChild variant="ghost" className="mb-4"><Link to="/dashboard"><ArrowLeft />Retour</Link></Button>
    <h1 className="font-display text-2xl font-bold">Paramètres et notifications</h1>
    <section className="mt-6 border-y border-border py-5 space-y-4">
      <div className="flex items-center gap-3"><Bell className="text-primary h-5 w-5" /><div className="flex-1"><h2 className="font-semibold">Notifications sur le téléphone</h2><p className="text-xs text-muted-foreground mt-1">{status}</p></div></div>
      <div className="flex flex-wrap gap-2"><Button onClick={togglePush} disabled={busy}>{busy && <Loader2 className="animate-spin" />}{push ? "Désactiver" : "Activer les notifications"}</Button><Button variant="outline" disabled={!push || busy} onClick={testPush}>Envoyer un test</Button></div>
    </section>
    <section className="py-5 space-y-5 border-b border-border">
      <div className="flex items-center justify-between gap-3"><label htmlFor="notification-sound" className="flex gap-2 items-center"><Volume2 className="h-5 w-5" />Alertes sonores</label><Switch id="notification-sound" checked={preferences.sound} onCheckedChange={(value) => updatePreference("sound", value)} /></div>
      <div className="flex items-center justify-between gap-3"><label htmlFor="notification-vibration" className="flex gap-2 items-center"><Vibrate className="h-5 w-5" />Vibration</label><Switch id="notification-vibration" checked={preferences.vibration} onCheckedChange={(value) => updatePreference("vibration", value)} /></div>
      <div className="flex flex-wrap gap-2">{[["sale", "Son vente"], ["gain", "Son gain"], ["message", "Son message"]].map(([type, label]) => <Button key={type} variant="outline" onClick={() => playNotificationSound(type)}><Volume2 />{label}</Button>)}</div>
    </section>
    <Button asChild variant="outline" className="mt-6"><Link to="/produits">Mes produits</Link></Button>
  </div>;
}