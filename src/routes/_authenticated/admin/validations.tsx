import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/validations")({
  component: ValidationsPage,
});

type Status = "pending" | "active" | "rejected";

interface Row {
  id: string;
  full_name: string | null;
  phone: string | null;
  country: string | null;
  status: string;
  created_at: string;
  member_number: number | null;
  rejection_reason: string | null;
}

function waLink(phone: string | null | undefined, text: string) {
  const raw = (phone ?? "").replace(/[^\d]/g, "");
  if (!raw) return null;
  const num = raw.startsWith("227") ? raw : `227${raw}`;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}

function ValidationsPage() {
  const [tab, setTab] = useState<Status>("pending");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [modal, setModal] = useState<{ link: string; name: string; phone: string | null } | null>(null);

  const load = useCallback(async () => {
    setRows(null);
    const { data, error } = await supabase
      .from("profiles")
      .select("id,full_name,phone,country,status,created_at,member_number,rejection_reason")
      .eq("status", tab)
      .order("created_at", { ascending: false })
      .limit(300);
    if (error) {
      toast.error("Impossible de charger les comptes : " + error.message);
      setRows([]);
      return;
    }
    setRows((data ?? []) as unknown as Row[]);
  }, [tab]);

  useEffect(() => {
    load();
  }, [load]);

  async function approve(row: Row) {
    setBusy(row.id);
    const { data, error } = await supabase.rpc("decide_account_validation", {
      _user_id: row.id,
      _approve: true,
      _reason: undefined,
    });
    setBusy(null);
    if (error) return toast.error("Échec de la validation : " + error.message);
    const res = data as { token?: string | null } | null;
    toast.success("Compte validé ✓");
    if (res?.token) {
      setModal({
        link: `${window.location.origin}/auth?token=${res.token}`,
        name: row.full_name ?? "Membre",
        phone: row.phone,
      });
    }
    load();
  }

  async function reject(row: Row) {
    const reason = prompt("Motif du refus :");
    if (!reason) return;
    setBusy(row.id);
    const { error } = await supabase.rpc("decide_account_validation", {
      _user_id: row.id,
      _approve: false,
      _reason: reason,
    });
    setBusy(null);
    if (error) return toast.error("Échec du refus : " + error.message);
    toast.success("Compte refusé");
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

  const tabs: { key: Status; label: string }[] = [
    { key: "pending", label: "En attente" },
    { key: "active", label: "Validés" },
    { key: "rejected", label: "Refusés" },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-extrabold">Validations de comptes</h1>
        <p className="text-sm text-muted-foreground">
          Approuvez ou refusez les nouvelles inscriptions et envoyez le lien d'accès unique.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              tab === t.key
                ? "bg-hero text-primary-foreground shadow"
                : "border border-border text-foreground/80 hover:bg-accent"
            }`}
          >
            {t.label}
          </button>
        ))}
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Recherche nom, téléphone..."
          className="ml-auto rounded-lg border border-input bg-background px-3 py-2 text-sm w-full sm:w-72"
        />
      </div>

      {rows === null ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-muted/60 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card/60 p-10 text-center text-sm text-muted-foreground">
          Aucun compte dans cette catégorie.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => {
            const wa = waLink(
              r.phone,
              `Bonjour ${r.full_name ?? ""}, ici l'équipe ADS concernant la validation de votre compte.`,
            );
            return (
              <div
                key={r.id}
                className="rounded-xl border border-border bg-card/60 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="font-semibold truncate">
                    {r.full_name ?? "Sans nom"}{" "}
                    {r.member_number ? (
                      <span className="text-xs text-muted-foreground">#{r.member_number}</span>
                    ) : null}
                  </div>
                  <div className="text-xs text-muted-foreground font-mono">
                    {r.phone ?? "—"} · {r.country ?? "—"}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Inscrit le {new Date(r.created_at).toLocaleDateString("fr-FR")}
                  </div>
                  {r.rejection_reason && (
                    <div className="text-xs text-destructive mt-1">Motif : {r.rejection_reason}</div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {wa ? (
                    <a
                      href={wa}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      💬 WhatsApp
                    </a>
                  ) : (
                    <span className="rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground">
                      Pas de numéro
                    </span>
                  )}
                  {tab === "pending" && (
                    <>
                      <button
                        disabled={busy === r.id}
                        onClick={() => approve(r)}
                        className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                      >
                        {busy === r.id ? "..." : "Approuver"}
                      </button>
                      <button
                        disabled={busy === r.id}
                        onClick={() => reject(r)}
                        className="rounded-md border border-destructive px-3 py-1.5 text-xs font-semibold text-destructive disabled:opacity-50"
                      >
                        Rejeter
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 space-y-4">
            <h2 className="font-display text-lg font-bold">Lien d'accès unique</h2>
            <p className="text-sm text-muted-foreground">
              Valable 24 h. Envoyez-le à {modal.name}.
            </p>
            <div className="rounded-lg bg-muted p-3 text-xs font-mono break-all">{modal.link}</div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(modal.link);
                  toast.success("Lien copié");
                }}
                className="rounded-md border border-border px-3 py-2 text-xs font-semibold hover:bg-accent"
              >
                Copier
              </button>
              {waLink(modal.phone, `Bonjour ${modal.name}, votre compte ADS est validé ✅\nVoici votre lien d'accès (valable 24h) : ${modal.link}`) && (
                <a
                  href={
                    waLink(
                      modal.phone,
                      `Bonjour ${modal.name}, votre compte ADS est validé ✅\nVoici votre lien d'accès (valable 24h) : ${modal.link}`,
                    )!
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  💬 Envoyer par WhatsApp
                </a>
              )}
              <button
                onClick={() => setModal(null)}
                className="ml-auto rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
