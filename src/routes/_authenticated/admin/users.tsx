import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/admin/users")({
  component: UsersPage,
});

interface Row {
  id: string;
  full_name: string | null;
  phone: string | null;
  country: string | null;
  status: string;
  created_at: string;
  wallet: { balance: number }[] | null;
  roles: { role: string }[] | null;
}

function UsersPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    setRows(null);
    const { data, error } = await supabase
      .from("profiles")
      .select("id,full_name,phone,country,status,created_at,wallet:wallets(balance),roles:user_roles(role)")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) {
      toast.error(error.message);
      setRows([]);
      return;
    }
    setRows((data ?? []) as unknown as Row[]);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function adjust(userId: string) {
    const raw = prompt("Montant à ajouter au solde (ex: 5000 ou -2000 pour retirer) :");
    if (!raw) return;
    const delta = Number(raw);
    if (isNaN(delta) || delta === 0) return toast.error("Montant invalide");
    const reason = prompt("Motif :") ?? "Ajustement admin";
    const { error } = await supabase.rpc("admin_adjust_balance", {
      _user_id: userId,
      _delta: delta,
      _reason: reason,
    });
    if (error) return toast.error(error.message);
    toast.success("Solde mis à jour");
    load();
  }

  const filtered = (rows ?? []).filter((r) => {
    if (!q) return true;
    const t = q.toLowerCase();
    return (
      r.full_name?.toLowerCase().includes(t) ||
      r.phone?.toLowerCase().includes(t) ||
      r.country?.toLowerCase().includes(t)
    );
  });

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-1"><BackArrow fallback="/admin" /><h1 className="font-display text-2xl font-extrabold">Utilisateurs</h1></div>
          <p className="text-sm text-muted-foreground">{rows?.length ?? 0} comptes</p>
        </div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Recherche..."
          className="rounded-lg border border-input bg-background px-3 py-2 text-sm w-72"
        />
      </div>

      {rows === null ? (
        <div className="text-sm text-muted-foreground">Chargement...</div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card/60">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left">Nom</th>
                <th className="px-4 py-3 text-left">Téléphone</th>
                <th className="px-4 py-3 text-left">Pays</th>
                <th className="px-4 py-3 text-left">Statut</th>
                <th className="px-4 py-3 text-left">Rôles</th>
                <th className="px-4 py-3 text-right">Solde</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const balance = r.wallet?.[0]?.balance ?? 0;
                const roles = (r.roles ?? []).map((x) => x.role).join(", ");
                const waRaw = (r.phone ?? "").replace(/[^\d]/g, "");
                const waNumber = waRaw.startsWith("227") ? waRaw : waRaw ? `227${waRaw}` : "";
                const waLink = waNumber
                  ? `https://wa.me/${waNumber}?text=${encodeURIComponent(`Bonjour ${r.full_name ?? ""}, ADS vous contacte.`)}`
                  : null;
                return (
                  <tr key={r.id} className="border-t border-border/60">
                    <td className="px-4 py-3 font-medium">{r.full_name ?? "—"}</td>
                    <td className="px-4 py-3 font-mono text-xs">{r.phone ?? "—"}</td>
                    <td className="px-4 py-3">{r.country ?? "—"}</td>
                    <td className="px-4 py-3 capitalize">{r.status}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{roles}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {Number(balance).toLocaleString("fr-FR")} FCFA
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      {waLink && (
                        <a
                          href={waLink} target="_blank" rel="noreferrer"
                          className="inline-block rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          WhatsApp
                        </a>
                      )}
                      <button
                        onClick={() => adjust(r.id)}
                        className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-accent"
                      >
                        Ajuster solde
                      </button>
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
