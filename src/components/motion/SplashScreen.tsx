import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import adsLogo from "@/assets/ads-logo.jpg.asset.json";

export function SplashScreen() {
  const [show, setShow] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const key = "ads_splash_shown";
    if (sessionStorage.getItem(key)) {
      setShow(false);
      return;
    }
    const t = setTimeout(() => {
      sessionStorage.setItem(key, "1");
      setShow(false);
    }, 1400);
    return () => clearTimeout(t);
  }, []);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.5, ease: "easeOut" } }}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-gradient-to-br from-[#0c1430] via-[#111a3f] to-[#0c1430]"
        >
          <motion.div
            initial={{ scale: 0.6, opacity: 0, filter: "blur(12px)" }}
            animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center gap-4"
          >
            <div className="relative">
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 3, ease: "linear" }}
                className="absolute inset-0 rounded-3xl bg-gradient-to-tr from-primary/40 via-fuchsia-500/40 to-cyan-400/40 blur-2xl"
              />
              <img
                src={adsLogo.url}
                alt="Logo ADS"
                className="relative h-24 w-24 rounded-3xl object-cover shadow-2xl"
              />
            </div>
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35, duration: 0.4 }}
              className="text-sm font-medium tracking-widest text-white/70"
            >
              APPRENDRE · ENTREPRENDRE · GAGNER
            </motion.p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
