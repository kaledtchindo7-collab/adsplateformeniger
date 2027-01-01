import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageCircle,
  PauseCircle,
  Search,
  Store,
} from "lucide-react";
import { BackArrow } from "@/components/BackArrow";
import { ReasonDialog } from "@/components/ReasonDialog";

export const Route = createFileRoute("/_authenticated/admin/validations")({
  component: ValidationsPage,
});

/* ---------- Comptes ---------- */

type AccountStatus = "pending" | "active" | "rejected";

interface AccountRow {
  id: string;
  full_name: string | null;
  phone: string | null;
  country: string | null;
  status: string;
  created_at: string;
  member_number: number | null;
  rejection_reason: string | null;
}

/* ---------- Boutiques ---------- */

type ShopStatus = "pending" | "approved" | "rejected" | "suspended";

interface ShopRow {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  category: string | null;
  status: ShopStatus;
  submitted_at: string | null;
  created_at: string;
  logo_url: string | null;
  rejection_reason: string | null;
}

const SHOP_TABS: { key: ShopStatus; label: string }[] = [
  { key: "pending", label: "En attente" },
  { key: "approved", label: "Approuvées" },
  { key: "rejected", label: "Refusées" },
  { key: "suspended", label: "Suspendues" },
];

const SHOP_STATUS_BADGE: Record<ShopStatus, { label: string; className: string }> = {
  pending: { label: "En attente", className: "bg-orange-500/15 text-orange-400" },
  approved: { label: "Approuvée", className: "bg-success/15 text-success" },
  rejected: { label: "Refusée", className: "bg-destructive/15 text-destructive" },
  suspended: { label: "Suspendue", className: "bg-yellow-500/15 text-yellow-400" },
};

function waLink(phone: string | null | undefined, text: string) {
  const raw = (phone ?? "").replace(/[^\d]/g, "");
  if (!raw) return null;
  const num = raw.startsWith("227") ? raw : `227${raw}`;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}

type Decision = "approve" | "reject" | "suspend" | "reinstate";

function ValidationsPage() {
  const [section, setSection] = useState<"accounts" | "shops">("accounts");

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6">
        <div className="flex items-center gap-1">
          <BackArrow fallback="/admin" />
          <h1 className="font-display text-2xl font-extrabold">Validations</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Approuvez ou refusez les inscriptions et les boutiques des vendeurs.
        </p>
      </div>

      <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Sections de validation">
        <button
          role="tab"
          aria-selected={section === "accounts"}
          onClick={() => setSection("accounts")}
          className={`h-11 rounded-full px-5 text-sm font-semibold transition ${section === "accounts" ? "bg-hero text-primary-foreground shadow" : "border border-border text-foreground/80 hover:bg-accent"}`}
        >
          Comptes
        </button>
        <button
          role="tab"
          aria-selected={section === "shops"}
          onClick={() => setSection("shops")}
          className={`h-11 rounded-full px-5 text-sm font-semibold transition ${section === "shops" ? "bg-hero text-primary-foreground shadow" : "border border-border text-foreground/80 hover:bg-accent"}`}
        >
          Boutiques
        </button>
      </div>

      {section === "accounts" ? <AccountsPanel /> : <ShopsPanel />}
    </div>
  );
}

function AccountsPanel() {
  const [tab, setTab] = useState<AccountStatus>("pending");
  const [rejectTarget, setRejectTarget] = useState<AccountRow | null>(null);
  const [rows, setRows] = useState<AccountRow[] | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [modal, setModal] = useState<{ link: string; name: string; phone: string | null } | null>(
    null,
  );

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
    setRows((data ?? []) as unknown as AccountRow[]);
  }, [tab]);

  useEffect(() => {
    load();
  }, [load]);

  async function approve(row: AccountRow) {
    setBusy(row.id);
    const { data, error } = await supabase.rpc("decide_account_validation", {
      _user_id: row.id,
      _approve: true,
      _reason: undefined,
    });
    setBusy(null);
    if (error) return toast.error("Échec de la validation : " + error.message);
    const res = data as { token?: string | null } | null;
    toast.success("Compte validé");
    if (res?.token) {
      setModal({
        link: `${window.location.origin}/auth?token=${res.token}`,
        name: row.full_name ?? "Membre",
        phone: row.phone,
      });
    }
    load();
  }

  async function reject(row: AccountRow, reason: string) {
    // Le motif vient de la modale intégrée (ReasonDialog) : déjà trimmé.
    setBusy(row.id);
    const { error } = await supabase.rpc("decide_account_validation", {
      _user_id: row.id,
      _approve: false,
      _reason: reason,
    });
    setBusy(null);
    if (error) return toast.error("Échec du refus : " + error.message);
    toast.success("Compte refusé");
    setRejectTarget(null);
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

  const tabs: { key: AccountStatus; label: string }[] = [
    { key: "pending", label: "En attente" },
    { key: "active", label: "Validés" },
    { key: "rejected", label: "Refusés" },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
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
        <div className="relative ml-auto w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Recherche nom, téléphone..."
            className="h-10 w-full rounded-lg border border-input bg-background pl-10 pr-3 text-sm"
          />
        </div>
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
                    <div className="text-xs text-destructive mt-1">
                      Motif : {r.rejection_reason}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {wa ? (
                    <a
                      href={wa}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-md bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
                  ) : (
                    <span className="inline-flex h-9 items-center rounded-md border border-border px-3 text-xs text-muted-foreground">
                      Pas de numéro
                    </span>
                  )}
                  {tab === "pending" && (
                    <>
                      <button
                        disabled={busy === r.id}
                        onClick={() => approve(r)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                      >
                        {busy === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}{" "}
                        Approuver
                      </button>
                      <button
                        disabled={busy === r.id}
                        onClick={() => setRejectTarget(r)}
                        className="h-9 rounded-md border border-destructive px-3 text-xs font-semibold text-destructive disabled:opacity-50"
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
              {waLink(
                modal.phone,
                `Bonjour ${modal.name}, votre compte ADS est validé.\nVoici votre lien d'accès (valable 24h) : ${modal.link}`,
              ) && (
                <a
                  href={
                    waLink(
                      modal.phone,
                      `Bonjour ${modal.name}, votre compte ADS est validé.\nVoici votre lien d'accès (valable 24h) : ${modal.link}`,
                    )!
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Envoyer par WhatsApp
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

      {/* Modale de refus intégrée (remplace prompt()) */}
      {rejectTarget && (
        <ReasonDialog
          key={rejectTarget.id}
          open
          title="Rejeter ce compte ?"
          description={`${rejectTarget.full_name ?? "Membre"} recevra le motif du refus.`}
          busy={busy === rejectTarget.id}
          onConfirm={(reason) => void reject(rejectTarget, reason)}
          onClose={() => setRejectTarget(null)}
        />
      )}
    </div>
  );
}

function ShopsPanel() {
  const [tab, setTab] = useState<ShopStatus>("pending");
  const [rows, setRows] = useState<ShopRow[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reasonModal, setReasonModal] = useState<{
    shop: ShopRow;
    decision: "reject" | "suspend";
  } | null>(null);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    setRows(null);
    const { data, error } = await supabase
      .from("boutiques")
      .select("id,name,slug,city,category,status,submitted_at,created_at,logo_url,rejection_reason")
      .eq("status", tab)
      .order("submitted_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(300);
    if (error) {
      toast.error("Impossible de charger les boutiques : " + error.message);
      setRows([]);
      return;
    }
    setRows((data ?? []) as unknown as ShopRow[]);
  }, [tab]);

  useEffect(() => {
    load();
  }, [load]);

  async function decide(shop: ShopRow, decision: Decision, reason?: string) {
    if (
      decision !== "approve" &&
      decision !== "reinstate" &&
      (!reason || reason.trim().length < 3)
    ) {
      toast.error("Motif obligatoire (3 caractères minimum)");
      return;
    }
    setBusy(shop.id);
    const { error } = await supabase.rpc("decide_shop_validation", {
      _shop_id: shop.id,
      _decision: decision,
      ...(decision === "reject" || decision === "suspend"
        ? { _reason: (reason ?? "").trim() }
        : {}),
    });
    setBusy(null);
    if (error) return toast.error("Échec de la décision : " + error.message);
    toast.success(
      decision === "approve"
        ? "Boutique approuvée"
        : decision === "reject"
          ? "Boutique refusée"
          : decision === "suspend"
            ? "Boutique suspendue"
            : "Boutique réactivée pour revalidation",
    );
    load();
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        {SHOP_TABS.map((t) => (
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
      </div>

      {rows === null ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-muted/60 animate-pulse" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-border bg-card/60 p-10 text-center text-sm text-muted-foreground">
          Aucune boutique dans cette catégorie.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => {
            const badge = SHOP_STATUS_BADGE[r.status] ?? SHOP_STATUS_BADGE.pending;
            return (
              <div
                key={r.id}
                className="rounded-xl border border-border bg-card/60 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {r.logo_url ? (
                    <img
                      src={r.logo_url}
                      alt=""
                      className="h-12 w-12 shrink-0 rounded-full border border-border object-cover"
                    />
                  ) : (
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-secondary">
                      <Store className="h-5 w-5 text-success" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold truncate">{r.name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {[r.city, r.category].filter(Boolean).join(" · ") || "Sans ville"} ·
                      /boutique/{r.slug}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {r.submitted_at
                        ? `Envoyée le ${new Date(r.submitted_at).toLocaleDateString("fr-FR")}`
                        : `Créée le ${new Date(r.created_at).toLocaleDateString("fr-FR")}`}
                    </div>
                    {r.rejection_reason && (
                      <div className="text-xs text-destructive mt-1">
                        Motif : {r.rejection_reason}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/boutique/${r.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-semibold text-foreground/80 hover:bg-accent"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Voir
                  </a>
                  {(tab === "pending" || tab === "rejected") && (
                    <button
                      disabled={busy === r.id}
                      onClick={() => decide(r, "approve")}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                    >
                      {busy === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}{" "}
                      Approuver
                    </button>
                  )}
                  {tab === "pending" && (
                    <button
                      disabled={busy === r.id}
                      onClick={() => {
                        setReason("");
                        setReasonModal({ shop: r, decision: "reject" });
                      }}
                      className="h-9 rounded-md border border-destructive px-3 text-xs font-semibold text-destructive disabled:opacity-50"
                    >
                      Refuser
                    </button>
                  )}
                  {tab === "approved" && (
                    <button
                      disabled={busy === r.id}
                      onClick={() => {
                        setReason("");
                        setReasonModal({ shop: r, decision: "suspend" });
                      }}
                      className="h-9 rounded-md border border-yellow-600 px-3 text-xs font-semibold text-yellow-500 disabled:opacity-50"
                    >
                      Suspendre
                    </button>
                  )}
                  {tab === "suspended" && (
                    <button
                      disabled={busy === r.id}
                      onClick={() => decide(r, "reinstate")}
                      className="h-9 rounded-md border border-border px-3 text-xs font-semibold text-foreground/80 hover:bg-accent disabled:opacity-50"
                    >
                      Réactiver
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {reasonModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 space-y-4">
            <h2 className="font-display flex items-center gap-2 text-lg font-bold">
              {reasonModal.decision === "reject" ? (
                <CheckCircle2 className="h-5 w-5 text-destructive" />
              ) : (
                <PauseCircle className="h-5 w-5 text-yellow-500" />
              )}
              {reasonModal.decision === "reject" ? "Refuser la boutique" : "Suspendre la boutique"}
            </h2>
            <p className="text-sm text-muted-foreground">
              Le motif est obligatoire : il sera envoyé au vendeur pour qu’il puisse corriger.
            </p>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={600}
              rows={4}
              placeholder={
                reasonModal.decision === "reject"
                  ? "Exemple : description trompeuse, photos non conformes…"
                  : "Exemple : plaintes clients en cours…"
              }
              className="w-full rounded-lg border border-input bg-background p-3 text-sm outline-none focus:border-primary"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setReasonModal(null)}
                className="rounded-md border border-border px-4 py-2 text-sm font-semibold hover:bg-accent"
              >
                Annuler
              </button>
              <button
                disabled={reason.trim().length < 3}
                onClick={async () => {
                  const { shop, decision } = reasonModal;
                  setReasonModal(null);
                  await decide(shop, decision, reason);
                }}
                className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
