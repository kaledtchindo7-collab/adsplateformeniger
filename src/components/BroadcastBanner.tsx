import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type Broadcast = {
  id: string;
  title: string;
  body: string;
  level: "info" | "success" | "warning" | "error";
};

const styles: Record<string, string> = {
  info: "bg-blue-500/15 text-blue-200 border-blue-500/40",
  success: "bg-emerald-500/15 text-emerald-200 border-emerald-500/40",
  warning: "bg-amber-500/15 text-amber-200 border-amber-500/40",
  error: "bg-red-500/15 text-red-200 border-red-500/40",
};

export function BroadcastBanner() {
  const [items, setItems] = useState<Broadcast[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      return new Set(JSON.parse(localStorage.getItem("ads_dismissed_broadcasts") || "[]"));
    } catch {
      return new Set();
    }
  });

  useEffect(() => {
    supabase
      .from("admin_broadcasts")
      .select("id,title,body,level")
      .eq("active", true)
      .order("created_at", { ascending: false })
      .limit(5)
      .then(({ data }) => setItems((data ?? []) as any));
  }, []);

  function dismiss(id: string) {
    const next = new Set(dismissed);
    next.add(id);
    setDismissed(next);
    try {
      localStorage.setItem("ads_dismissed_broadcasts", JSON.stringify([...next]));
    } catch {}
  }

  const visible = items.filter((i) => !dismissed.has(i.id));
  if (visible.length === 0) return null;

  return (
    <div className="space-y-2">
      {visible.map((b) => (
        <div
          key={b.id}
          className={`rounded-xl border px-4 py-3 flex items-start justify-between gap-3 ${
            styles[b.level] || styles.info
          }`}
        >
          <div>
            <p className="font-semibold text-sm">{b.title}</p>
            <p className="text-sm opacity-90 whitespace-pre-wrap">{b.body}</p>
          </div>
          <button
            onClick={() => dismiss(b.id)}
            className="text-xs opacity-80 hover:opacity-100 shrink-0"
            aria-label="Fermer"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
