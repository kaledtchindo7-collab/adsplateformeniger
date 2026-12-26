import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  component: SettingsPage,
});

const FIELDS: { key: string; label: string; hint?: string }[] = [
  { key: "registration_fee", label: "Prix d'inscription (FCFA)" },
  { key: "commission_rate", label: "Commission ADS", hint: "Ex: 0.05 = 5%" },
  { key: "transfer_fee", label: "Frais de transfert", hint: "Ex: 0.01 = 1%" },
  { key: "deposit_fee", label: "Frais de dépôt", hint: "Ex: 0.04 = 4%" },
  { key: "withdrawal_daily_cap", label: "Plafond retrait journalier (FCFA)" },
  { key: "withdrawals_enabled", label: "Retraits activés", hint: "true / false" },
  { key: "registrations_enabled", label: "Inscriptions activées", hint: "true / false" },
  { key: "maintenance_mode", label: "Mode maintenance", hint: "true / false" },
  { key: "support_whatsapp", label: "WhatsApp support", hint: "Ex: \"+22787379715\"" },
];

function SettingsPage() {
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from("platform_settings").select("key,value").then(({ data }) => {
      const m: Record<string, string> = {};
      (data ?? []).forEach((r: any) => (m[r.key] = JSON.stringify(r.value)));
      setValues(m);
    });
  }, []);

  async function save(key: string) {
    setBusy(true);
    let parsed: any;
    try {
      parsed = JSON.parse(values[key]);
    } catch {
      setBusy(false);
      return toast.error("Format JSON invalide");
    }
    const { error } = await supabase
      .from("platform_settings")
      .update({ value: parsed, updated_at: new Date().toISOString() })
      .eq("key", key);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Paramètre enregistré");
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <div className="mb-6 flex items-center gap-1"><BackArrow fallback="/admin" /><h1 className="font-display text-2xl font-extrabold">Paramètres plateforme</h1></div>
      <div className="space-y-3">
        {FIELDS.map((f) => (
          <div key={f.key} className="rounded-xl border border-border bg-card/60 p-4">
            <label className="block text-sm font-semibold">{f.label}</label>
            {f.hint && <p className="text-xs text-muted-foreground mt-0.5">{f.hint}</p>}
            <div className="mt-2 flex gap-2">
              <input
                value={values[f.key] ?? ""}
                onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
                className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm font-mono"
              />
              <button
                disabled={busy}
                onClick={() => save(f.key)}
                className="rounded-lg bg-hero px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
              >
                Enregistrer
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
