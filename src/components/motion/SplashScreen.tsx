import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import adsLogo from "@/assets/ads-logo.jpg.asset.json";

const KEY = "ads_splash_shown";
const DURATION = 1100;

type Props = {
  /** true = n'afficher l'écran de démarrage que dans l'application installée */
  onlyInstalled?: boolean;
};

export function SplashScreen({ onlyInstalled = false }: Props) {
  const [show, setShow] = useState(true);
  const reduce = useReducedMotion();

  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem(KEY) === "1";
    } catch {
      // stockage indisponible (navigation privée) : on continue
    }

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;

    if (seen || (onlyInstalled && !standalone)) {
      setShow(false);
      return;
    }

    const t = setTimeout(() => {
      try {
        sessionStorage.setItem(KEY, "1");
      } catch {
        // ignoré
      }
      setShow(false);
    }, DURATION);
    return () => clearTimeout(t);
  }, [onlyInstalled]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          role="presentation"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: reduce ? 0 : 0.35, ease: "easeOut" } }}
          className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#0c1430]"
          style={{
            paddingTop: "env(safe-area-inset-top, 0px)",
            paddingBottom: "env(safe-area-inset-bottom, 0px)",
          }}
        >
          <motion.div
            initial={reduce ? { opacity: 0 } : { scale: 0.9, opacity: 0 }}
            animate={reduce ? { opacity: 1 } : { scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center gap-5"
          >
            <img
              src={adsLogo.url}
              alt="Logo ADS"
              decoding="async"
              className="h-24 w-24 rounded-3xl object-cover shadow-2xl ring-1 ring-white/10"
            />
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.25, duration: 0.4 }}
              className="text-xs font-medium tracking-[0.25em] text-white/70 sm:text-sm"
            >
              APPRENDRE · ENTREPRENDRE · GAGNER
            </motion.p>
          </motion.div>

          {/* Fine barre de progression */}
          <div className="absolute bottom-16 h-0.5 w-28 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
            <motion.div
              initial={{ width: "0%" }}
              animate={{ width: "100%" }}
              transition={{ duration: DURATION / 1000, ease: "easeInOut" }}
              className="h-full rounded-full bg-primary"
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
      }
