import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/admin/promo")({
  component: PromoPage,
});

type Promo = {
  id: string;
  code: string;
  description: string | null;
  discount_type: string;
  discount_value: number;
  max_uses: number | null;
  uses_count: number;
  active: boolean;
  expires_at: string | null;
};

function PromoPage() {
  const [rows, setRows] = useState<Promo[]>([]);
  const [code, setCode] = useState("");
  const [desc, setDesc] = useState("");
  const [type, setType] = useState<"percent" | "amount" | "bonus">("percent");
  const [value, setValue] = useState("10");
  const [maxUses, setMaxUses] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data } = await supabase
      .from("promo_codes")
      .select("*")
      .order("created_at", { ascending: false });
    setRows((data ?? []) as any);
  }

  useEffect(() => {
    load();
  }, []);

  async function create() {
    if (!code.trim()) return;
    setBusy(true);
    const { error } = await supabase.from("promo_codes").insert({
      code: code.trim().toUpperCase(),
      description: desc.trim() || null,
      discount_type: type,
      discount_value: Number(value) || 0,
      max_uses: maxUses ? Number(maxUses) : null,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Code promo créé");
    setCode("");
    setDesc("");
    setValue("10");
    setMaxUses("");
    load();
  }

  async function toggle(row: Promo) {
    await supabase.from("promo_codes").update({ active: !row.active }).eq("id", row.id);
    load();
  }

  async function remove(id: string) {
    if (!confirm("Supprimer ce code ?")) return;
    await supabase.from("promo_codes").delete().eq("id", id);
    load();
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-1"><BackArrow fallback="/admin" /><h1 className="text-2xl font-bold">Codes Promo</h1></div>

      <div className="rounded-xl border border-border/60 bg-card p-4 space-y-3">
        <h2 className="font-semibold">Créer un code</h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="CODE"
            className="rounded-md bg-background border border-border/60 px-3 py-2 text-sm"
          />
          <input
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Description"
            className="rounded-md bg-background border border-border/60 px-3 py-2 text-sm md:col-span-2"
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value as any)}
            className="rounded-md bg-background border border-border/60 px-3 py-2 text-sm"
          >
            <option value="percent">% Réduction</option>
            <option value="amount">Montant FCFA</option>
            <option value="bonus">Bonus wallet</option>
          </select>
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Valeur"
            className="rounded-md bg-background border border-border/60 px-3 py-2 text-sm"
          />
          <input
            value={maxUses}
            onChange={(e) => setMaxUses(e.target.value)}
            placeholder="Utilisations max (vide = illimité)"
            className="rounded-md bg-background border border-border/60 px-3 py-2 text-sm md:col-span-4"
          />
          <button
            onClick={create}
            disabled={busy}
            className="rounded-md bg-primary text-primary-foreground font-semibold px-4 py-2 text-sm disabled:opacity-60"
          >
            Créer
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-border/60 bg-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/30 text-left">
            <tr>
              <th className="px-3 py-2">Code</th>
              <th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">Valeur</th>
              <th className="px-3 py-2">Utilisations</th>
              <th className="px-3 py-2">Statut</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-border/40">
                <td className="px-3 py-2 font-mono font-semibold">{r.code}</td>
                <td className="px-3 py-2">{r.discount_type}</td>
                <td className="px-3 py-2">{r.discount_value}</td>
                <td className="px-3 py-2">
                  {r.uses_count}
                  {r.max_uses ? ` / ${r.max_uses}` : ""}
                </td>
                <td className="px-3 py-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs ${
                      r.active ? "bg-emerald-500/20 text-emerald-400" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {r.active ? "Actif" : "Inactif"}
                  </span>
                </td>
                <td className="px-3 py-2 text-right space-x-2">
                  <button onClick={() => toggle(r)} className="text-xs underline">
                    {r.active ? "Désactiver" : "Activer"}
                  </button>
                  <button onClick={() => remove(r.id)} className="text-xs text-red-400 underline">
                    Supprimer
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                  Aucun code promo
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
