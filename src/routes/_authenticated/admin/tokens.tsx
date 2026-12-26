import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/admin/tokens")({
  component: TokensPage,
});

interface Token { id: string; token: string; label: string | null; purpose: string; max_uses: number; uses: number; expires_at: string | null; created_at: string; }

function generate(len = 24) {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let out = "";
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function TokensPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Token[]>([]);
  const [label, setLabel] = useState("");
  const [purpose, setPurpose] = useState("invite");
  const [maxUses, setMaxUses] = useState(1);
  const [expires, setExpires] = useState("");

  const load = () => supabase.from("admin_tokens").select("*").order("created_at", { ascending: false }).limit(200)
    .then(({ data }) => setRows((data ?? []) as Token[]));

  useEffect(() => { load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    const token = generate();
    const { error } = await supabase.from("admin_tokens").insert({
      token, label: label || null, purpose, max_uses: maxUses,
      expires_at: expires ? new Date(expires).toISOString() : null,
      created_by: user.id,
    });
    if (error) return toast.error(error.message);
    toast.success("Token créé");
    setLabel(""); setMaxUses(1); setExpires("");
    load();
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="mb-1 flex items-center gap-1"><BackArrow fallback="/admin" /><h1 className="font-display text-2xl font-extrabold">Générateur de liens & tokens</h1></div>
      <p className="text-sm text-muted-foreground mb-6">Créez des liens d'invitation ou d'accès sécurisés.</p>

      <form onSubmit={create} className="rounded-xl border border-border bg-card/60 p-5 grid gap-3 sm:grid-cols-2 mb-8">
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Libellé (ex: Campagne oct.)" className="rounded-md border border-input bg-background px-3 py-2 text-sm sm:col-span-2" />
        <select value={purpose} onChange={(e) => setPurpose(e.target.value)} className="rounded-md border border-input bg-background px-3 py-2 text-sm">
          <option value="invite">Invitation</option>
          <option value="access">Accès direct</option>
          <option value="promo">Code promo</option>
        </select>
        <input type="number" min={1} value={maxUses} onChange={(e) => setMaxUses(Number(e.target.value))} placeholder="Utilisations max" className="rounded-md border border-input bg-background px-3 py-2 text-sm" />
        <input type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} placeholder="Expiration (opt.)" className="rounded-md border border-input bg-background px-3 py-2 text-sm sm:col-span-2" />
        <button className="rounded-lg bg-hero px-5 py-2.5 text-sm font-bold text-primary-foreground sm:col-span-2">Générer un token</button>
      </form>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">Aucun token</div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card/60">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left">Libellé</th>
                <th className="px-4 py-3 text-left">Token / Lien</th>
                <th className="px-4 py-3 text-left">Usage</th>
                <th className="px-4 py-3 text-left">Expire</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const link = typeof window !== "undefined" ? `${window.location.origin}/auth?token=${r.token}` : "";
                return (
                  <tr key={r.id} className="border-t border-border/60">
                    <td className="px-4 py-3">{r.label ?? "—"}<div className="text-xs text-muted-foreground">{r.purpose}</div></td>
                    <td className="px-4 py-3 font-mono text-xs break-all max-w-xs">{link}</td>
                    <td className="px-4 py-3">{r.uses}/{r.max_uses}</td>
                    <td className="px-4 py-3 text-xs">{r.expires_at ? new Date(r.expires_at).toLocaleString("fr-FR") : "—"}</td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => { navigator.clipboard.writeText(link); toast.success("Lien copié"); }}
                        className="rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted">Copier</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
