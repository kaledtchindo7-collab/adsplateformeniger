import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

function useCountdown(target: Date | string | number | null | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!target) return null;
  const end = new Date(target).getTime();
  const diff = Math.max(0, end - now);
  const s = Math.floor(diff / 1000);
  return {
    d: Math.floor(s / 86400),
    h: Math.floor((s % 86400) / 3600),
    m: Math.floor((s % 3600) / 60),
    s: s % 60,
    done: diff === 0,
  };
}

function FlipCell({ value, label }: { value: number; label: string }) {
  const v = String(value).padStart(2, "0");
  return (
    <div className="flex flex-col items-center">
      <div className="relative h-14 w-14 overflow-hidden rounded-xl bg-gradient-to-br from-slate-900 to-slate-800 shadow-inner">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={v}
            initial={{ y: "-100%", opacity: 0 }}
            animate={{ y: "0%", opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ duration: 0.28, ease: "easeOut" }}
            className="absolute inset-0 flex items-center justify-center text-2xl font-bold tabular-nums text-white"
          >
            {v}
          </motion.span>
        </AnimatePresence>
      </div>
      <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
    </div>
  );
}

export function FlipCountdown({
  target,
  className,
}: {
  target: Date | string | number | null | undefined;
  className?: string;
}) {
  const c = useCountdown(target);
  if (!c) return null;
  if (c.done) return <span className="text-sm font-semibold text-destructive">Terminé</span>;
  return (
    <div className={cn("flex items-end gap-2", className)}>
      {c.d > 0 && <FlipCell value={c.d} label="J" />}
      <FlipCell value={c.h} label="H" />
      <FlipCell value={c.m} label="M" />
      <FlipCell value={c.s} label="S" />
    </div>
  );
}
