import { useCallback, useEffect, useRef, useState } from "react";
import { Info, CheckCircle2, AlertTriangle, OctagonAlert, X, ChevronDown, type LucideIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type Level = "info" | "success" | "warning" | "error";
type Broadcast = { id: string; title: string; body: string; level: Level };

const STORAGE_KEY = "ads_dismissed_broadcasts";
const MAX_VISIBLE = 2;
const REFRESH_AFTER_MS = 5 * 60 * 1000;

const LEVELS: Record<Level, { icon: LucideIcon; box: string; iconColor: string }> = {
  info: { icon: Info, box: "border-primary/40 bg-primary/10", iconColor: "text-primary" },
  success: { icon: CheckCircle2, box: "border-success/40 bg-success/10", iconColor: "text-success" },
  warning: { icon: AlertTriangle, box: "border-amber-500/40 bg-amber-500/10", iconColor: "text-amber-500" },
  error: { icon: OctagonAlert, box: "border-destructive/40 bg-destructive/10", iconColor: "text-destructive" },
};

function readDismissed(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"));
  } catch {
    return new Set();
  }
}
function writeDismissed(ids: Set<string>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    // stockage indisponible (navigation privée) : l'annonce reviendra au prochain chargement
  }
}

export function BroadcastBanner() {
  const [items, setItems] = useState<Broadcast[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState(false);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("admin_broadcasts")
      .select("id,title,body,level")
      .eq("active", true)
      .order("created_at", { ascending: false })
      .limit(5);
    if (error || !mounted.current) return; // en cas d'erreur, on garde ce qui est déjà affiché
    const list = (data ?? []).map((b) => ({
      ...b,
      level: (b.level in LEVELS ? b.level : "info") as Level,
    })) as Broadcast[];
    setItems(list);

    // On oublie les annonces fermées qui n'existent plus
    const live = new Set(list.map((b) => b.id));
    setDismissed((prev) => {
      const next = new Set([...prev].filter((id) => live.has(id)));
      if (next.size !== prev.size) writeDismissed(next);
      return next.size === prev.size ? prev : next;
    });
  }, []);

  useEffect(() => {
    mounted.current = true;
    setDismissed(readDismissed());
    void load();

    // Mise à jour quand l'utilisateur revient sur l'application après quelques minutes
    let last = Date.now();
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - last > REFRESH_AFTER_MS) {
        last = Date.now();
        void load();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      mounted.current = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  function dismiss(id: string) {
    const next = new Set(dismissed);
    next.add(id);
    setDismissed(next);
    writeDismissed(next);
  }

  const visible = items.filter((i) => !dismissed.has(i.id));
  if (visible.length === 0) return null;

  const shown = expanded ? visible : visible.slice(0, MAX_VISIBLE);
  const hidden = visible.length - shown.length;

  return (
    <section aria-label="Annonces ADS" className="space-y-2">
      {shown.map((b) => {
        const { icon: Icon, box, iconColor } = LEVELS[b.level];
        return (
          <div key={b.id} role="status" className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-foreground ${box}`}>
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconColor}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-semibold">{b.title}</p>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-muted-foreground">{b.body}</p>
            </div>
            <button
              type="button"
              onClick={() => dismiss(b.id)}
              aria-label={`Fermer l'annonce : ${b.title}`}
              className="-mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronDown className="h-4 w-4" />
          Voir {hidden} autre{hidden > 1 ? "s" : ""} annonce{hidden > 1 ? "s" : ""}
        </button>
      )}
    </section>
  );
                             }
