import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Copy } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/parrainage")({
  component: ParrainagePage,
});

interface Filleul {
  referred_id: string;
  created_at: string;
  reward_amount: number;
  reward_paid: boolean;
  profile: { full_name: string | null } | null;
}

function ParrainagePage() {
  const { user } = useAuth();
  const [code, setCode] = useState<string>("");
  const [filleuls, setFilleuls] = useState<Filleul[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: prof } = await supabase.from("profiles").select("referral_code").eq("id", user.id).maybeSingle();
      setCode((prof as { referral_code?: string })?.referral_code ?? "");

      const { data: refs } = await supabase
        .from("referrals")
        .select("referred_id, created_at, reward_amount, reward_paid")
        .eq("referrer_id", user.id)
        .order("created_at", { ascending: false });
      const ids = (refs ?? []).map((r) => r.referred_id);
      let profs: Record<string, { full_name: string | null }> = {};
      if (ids.length) {
        const { data: p } = await supabase.from("profiles").select("id,full_name").in("id", ids);
        profs = Object.fromEntries((p ?? []).map((x) => [x.id, x]));
      }
      setFilleuls((refs ?? []).map((r) => ({ ...r, profile: profs[r.referred_id] ?? null })));
    })();
  }, [user]);

  const link = typeof window !== "undefined" ? `${window.location.origin}/auth?ref=${code}` : "";

  function copy(text: string) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success("Copié");
    setTimeout(() => setCopied(false), 2000);
  }

  const shareText = `Je gagne sur ADS ! Rejoins-moi avec mon code ${code} : ${link}`;
  const activeCount = filleuls.length;
  const totalEarned = filleuls.reduce((s, f) => s + Number(f.reward_amount), 0);

  const badge =
    activeCount >= 50 ? { name: "Diamant", next: null }
    : activeCount >= 20 ? { name: "Or", next: { threshold: 50, label: "Diamant" } }
    : activeCount >= 10 ? { name: "Argent", next: { threshold: 20, label: "Or" } }
    : activeCount >= 5 ? { name: "Bronze", next: { threshold: 10, label: "Argent" } }
    : { name: "Aucun", next: { threshold: 5, label: "Bronze" } };
  const progress = badge.next ? Math.min(100, (activeCount / badge.next.threshold) * 100) : 100;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="mb-6 flex items-center gap-1"><BackArrow /><h1 className="font-display text-2xl font-extrabold">Parrainage</h1></div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Filleuls actifs" value={String(activeCount)} accent />
        <Stat label="Gains parrainage" value={`${totalEarned.toLocaleString("fr-FR")} FCFA`} />
        <Stat label="Badge" value={badge.name} />
      </div>

      {badge.next && (
        <div className="mt-4 rounded-xl border border-border p-4">
          <div className="text-xs text-muted-foreground mb-2">
            Prochain badge : <strong>{badge.next.label}</strong> ({activeCount}/{badge.next.threshold})
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div className="h-full bg-hero" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}

      <div className="mt-8 rounded-2xl border border-gold/40 bg-gradient-to-br from-gold/10 to-transparent p-6">
        <div className="grid gap-6 md:grid-cols-[auto_1fr] items-center">
          <div className="bg-white p-3 rounded-xl mx-auto">
            <QRCodeSVG value={link} size={140} level="M" />
          </div>
          <div>
            <div className="text-xs uppercase tracking-widest text-gold font-bold">Votre code parrainage</div>
            <div className="mt-2 flex items-center gap-2">
              <div className="font-mono text-3xl font-extrabold tracking-widest">{code}</div>
              <button onClick={() => copy(code)} className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-accent">
                {copied ? "Copié" : "Copier"}
              </button>
            </div>
            <div className="mt-4">
              <div className="text-xs text-muted-foreground mb-1">Lien de parrainage</div>
              <div className="flex gap-2">
                <input readOnly value={link} className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-xs" />
                <button onClick={() => copy(link)} className="grid place-items-center rounded-md border border-border px-3 py-2 text-xs hover:bg-accent"><Copy className="h-3.5 w-3.5" /></button>
              </div>
            </div>
            <div className="mt-4 flex gap-2 flex-wrap">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                target="_blank" rel="noreferrer"
                className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white"
              >WhatsApp</a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`}
                target="_blank" rel="noreferrer"
                className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
              >Facebook</a>
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(shareText)}`}
                target="_blank" rel="noreferrer"
                className="rounded-lg bg-sky-600 hover:bg-sky-700 px-4 py-2 text-xs font-semibold text-white"
              >Telegram</a>
            </div>
          </div>
        </div>
      </div>

      <h2 className="font-display text-lg font-bold mt-10 mb-3">Mes filleuls ({filleuls.length})</h2>
      {filleuls.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Aucun filleul pour l'instant. Partagez votre code !
        </div>
      ) : (
        <div className="rounded-xl border border-border divide-y divide-border/60">
          {filleuls.map((f) => (
            <div key={f.referred_id} className="flex items-center justify-between p-3 text-sm">
              <div>
                <div className="font-medium">{f.profile?.full_name ?? "Membre"}</div>
                <div className="text-xs text-muted-foreground">{new Date(f.created_at).toLocaleDateString("fr-FR")}</div>
              </div>
              <div className={`text-xs font-semibold ${f.reward_paid ? "text-emerald-400" : "text-orange-400"}`}>
                {f.reward_paid ? `+${Number(f.reward_amount).toLocaleString("fr-FR")} FCFA` : "En attente"}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`rounded-xl border border-border p-5 ${accent ? "bg-hero text-primary-foreground" : "bg-background/60"}`}>
      <div className={`text-[11px] uppercase tracking-widest ${accent ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{label}</div>
      <div className="mt-2 font-display text-2xl font-extrabold">{value}</div>
    </div>
  );
}
