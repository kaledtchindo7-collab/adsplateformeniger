import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { WifiOff } from "lucide-react";

/**
 * Démarrage connectivité :
 * 1. Enregistre le service worker unique de l'application
 *    (notifications push + mode hors connexion via importScripts) au chargement,
 *    pour TOUS les visiteurs — sans jamais demander de permission.
 *    Aucun pushManager.subscribe ici : l'abonnement aux notifications
 *    reste un choix volontaire de l'utilisateur, dans /parametres.
 * 2. Affiche un bandeau « Hors connexion » tant que navigator.onLine est faux.
 */
export function ConnectivityBoot() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/ads-messaging-sw.js", { scope: "/" }).catch(() => {
        // Échec silencieux (navigateur sans service worker, contexte non sécurisé…) :
        // l'application reste utilisable, simplement sans cache hors ligne.
      });
    }
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return (
    <AnimatePresence>
      {offline && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ y: -48, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -48, opacity: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="fixed inset-x-0 top-0 z-[70] flex items-center justify-center gap-2 bg-primary px-4 py-2 text-sm font-bold text-primary-foreground shadow-elegant"
        >
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>Hors connexion — les paiements nécessitent Internet</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
