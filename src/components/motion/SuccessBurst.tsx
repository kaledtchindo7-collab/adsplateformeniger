import confetti from "canvas-confetti";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";

/** Déclenche des confettis discrets. */
export function celebrate(options?: confetti.Options) {
  if (typeof window === "undefined") return;
  const defaults: confetti.Options = {
    particleCount: 60,
    spread: 70,
    startVelocity: 35,
    origin: { y: 0.7 },
    colors: ["#6366f1", "#a855f7", "#ec4899", "#22d3ee", "#facc15"],
    scalar: 0.9,
    ticks: 150,
  };
  confetti({ ...defaults, ...options });
}

type Props = { show: boolean; onDone?: () => void; message?: string };

/** Overlay checkmark SVG animé + confettis. */
export function SuccessBurst({ show, onDone, message = "Succès !" }: Props) {
  const [visible, setVisible] = useState(show);
  useEffect(() => {
    if (show) {
      setVisible(true);
      celebrate();
      const t = setTimeout(() => {
        setVisible(false);
        onDone?.();
      }, 1600);
      return () => clearTimeout(t);
    }
  }, [show, onDone]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="pointer-events-none fixed inset-0 z-[9998] flex items-center justify-center"
        >
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 18 }}
            className="flex flex-col items-center gap-3 rounded-3xl bg-white/95 px-8 py-6 shadow-2xl backdrop-blur-xl"
          >
            <svg width="72" height="72" viewBox="0 0 72 72">
              <motion.circle
                cx="36"
                cy="36"
                r="32"
                fill="none"
                stroke="url(#g)"
                strokeWidth="4"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
              />
              <motion.path
                d="M22 37 L33 48 L52 27"
                fill="none"
                stroke="url(#g)"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ delay: 0.35, duration: 0.35, ease: "easeOut" }}
              />
              <defs>
                <linearGradient id="g" x1="0" y1="0" x2="72" y2="72">
                  <stop offset="0%" stopColor="#22c55e" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
              </defs>
            </svg>
            <p className="text-lg font-bold text-slate-900">{message}</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
