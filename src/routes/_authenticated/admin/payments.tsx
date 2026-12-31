import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { generateReceipt } from "@/lib/receipt";
import { sendDepositApprovedEmail } from "@/lib/member-emails.functions";
import { Loader2 } from "lucide-react";
import { BackArrow } from "@/components/BackArrow";
import { ReasonDialog } from "@/components/ReasonDialog";

export const Route = createFileRoute("/_authenticated/admin/payments")({
  component: PaymentsPage,
});

type Status = "pending" | "approved" | "rejected";
interface Row {
  id: string;
  user_id: string;
  amount: number;
  reference: string;
  method: string;
  status: Status;
  created_at: string;
  rejection_reason: string | null;
  profile: { full_name: string | null; phone: string | null } | null;
}

function PaymentsPage() {
  const [tab, setTab] = useState<Status>("pending");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const sendDepositMail = useServerFn(sendDepositApprovedEmail);
  const [busy, setBusy] = useState<string | null>(null);
  const [tokenModal, setTokenModal] = useState<{ link: string; name: string } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Row | null>(null);

  const load = useCallback(async () => {
    setRows(null);
    let query = supabase
      .from("payment_requests")
      .select(
        "id,user_id,amount,reference,method,status,created_at,rejection_reason,profile:profiles(full_name,phone)",
      )
      .eq("status", tab)
      .order("created_at", { ascending: false })
      .limit(200);
    const { data, error } = await query;
    if (error) {
      toast.error(error.message);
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
    const { data, error } = await supabase.rpc("approve_payment_with_token", {
      _payment_id: row.id,
    });
    setBusy(null);
    if (error) return toast.error(error.message);
    const res = data as any;
    if (res?.ok === false) return toast.error("Déjà traité");
    toast.success("Paiement approuvé — Token généré");
    // Email « dépôt confirmé » au membre — meilleure effort, jamais bloquant.
    void sendDepositMail({
      data: {
        userId: row.user_id,
        amount: Number(row.amount),
        reference: row.reference,
        method: row.method,
      },
    }).catch(() => {});
    if (res?.token) {
      const link = `${window.location.origin}/auth?token=${res.token}`;
      setTokenModal({ link, name: row.profile?.full_name ?? "utilisateur" });
    }
    load();
  }

  async function reject(row: Row, reason: string) {
    // Le motif vient de la modale intégrée (ReasonDialog).
    setBusy(row.id);
    const { error } = await supabase.rpc("reject_payment", {
      _payment_id: row.id,
      _reason: reason,
    });
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success("Paiement rejeté");
    setRejectTarget(null);
    load();
  }

  const filtered = (rows ?? []).filter((r) => {
    if (!q) return true;
    const t = q.toLowerCase();
    return (
      r.reference.toLowerCase().includes(t) ||
      r.profile?.full_name?.toLowerCase().includes(t) ||
      String(r.amount).includes(t)
    );
  });

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-1">
            <BackArrow fallback="/admin" />
            <h1 className="font-display text-2xl font-extrabold">Paiements</h1>
          </div>
          <p className="text-sm text-muted-foreground">Yelen Pay — validation manuelle</p>
        </div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Recherche nom, référence, montant..."
          className="rounded-lg border border-input bg-background px-3 py-2 text-sm w-72"
        />
      </div>

      <div className="inline-flex rounded-lg bg-muted p-1 text-sm mb-4">
        {(["pending", "approved", "rejected"] as Status[]).map((s) => (
          <button
            key={s}
            onClick={() => setTab(s)}
            className={`px-4 py-1.5 rounded-md font-medium capitalize transition ${
              tab === s ? "bg-background shadow" : ""
            }`}
          >
            {s === "pending" ? "En attente" : s === "approved" ? "Payés" : "Rejetés"}
          </button>
        ))}
      </div>

      {rows === null ? (
        <div className="text-sm text-muted-foreground">Chargement...</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          Aucun paiement
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card/60">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left">Utilisateur</th>
                <th className="px-4 py-3 text-left">Référence</th>
                <th className="px-4 py-3 text-right">Montant</th>
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-left">Statut</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className="border-t border-border/60">
                  <td className="px-4 py-3">
                    <div className="font-medium">{r.profile?.full_name ?? "—"}</div>
                    <div className="text-xs text-muted-foreground">{r.profile?.phone ?? ""}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{r.reference}</td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {Number(r.amount).toLocaleString("fr-FR")} FCFA
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {new Date(r.created_at).toLocaleString("fr-FR")}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {r.status === "pending" ? (
                      <>
                        <button
                          disabled={busy === r.id}
                          onClick={() => approve(r)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {busy === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}{" "}
                          Approuver
                        </button>
                        <button
                          disabled={busy === r.id}
                          onClick={() => setRejectTarget(r)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          {busy === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}{" "}
                          Rejeter
                        </button>
                      </>
                    ) : (
                      <span className="text-xs text-muted-foreground mr-2">
                        {r.rejection_reason ?? "—"}
                      </span>
                    )}
                    <button
                      onClick={() =>
                        generateReceipt({
                          kind: "deposit",
                          id: r.id,
                          date: r.created_at,
                          amount: Number(r.amount),
                          status: r.status,
                          userName: r.profile?.full_name,
                          userPhone: r.profile?.phone,
                          reference: r.reference,
                          method: r.method,
                        })
                      }
                      className="rounded-md border border-border px-2.5 py-1.5 text-xs font-semibold hover:bg-muted transition"
                    >
                      PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tokenModal && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
          onClick={() => setTokenModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-card p-6 shadow-2xl border border-border"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-extrabold mb-1">Compte activé</h3>
            <p className="text-xs text-muted-foreground mb-3">
              Lien unique de connexion (valable 24 h) pour <b>{tokenModal.name}</b>.
            </p>
            <div className="rounded-lg bg-muted p-3 text-xs font-mono break-all mb-3">
              {tokenModal.link}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(tokenModal.link);
                  toast.success("Lien copié");
                }}
                className="rounded-md bg-slate-800 text-white text-xs font-bold py-2"
              >
                Copier
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Bonjour ${tokenModal.name}, votre compte ADS est activé ! Connectez-vous : ${tokenModal.link} (valable 24h) 🎉`)}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-md bg-green-600 text-white text-xs font-bold py-2 text-center"
              >
                WhatsApp
              </a>
              <button
                onClick={() => setTokenModal(null)}
                className="rounded-md border border-border text-xs font-bold py-2"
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
          title="Rejeter ce paiement ?"
          description={`Le membre verra le motif du refus et son paiement pourra être renvoyé.`}
          busy={busy === rejectTarget.id}
          onConfirm={(reason) => void reject(rejectTarget, reason)}
          onClose={() => setRejectTarget(null)}
        />
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: Status }) {
  const styles =
    status === "approved"
      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
      : status === "rejected"
        ? "bg-red-500/15 text-red-400 border-red-500/30"
        : "bg-amber-500/15 text-amber-400 border-amber-500/30";
  const label =
    status === "approved" ? "APPROUVÉ" : status === "rejected" ? "REJETÉ" : "EN ATTENTE";
  return (
    <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${styles}`}>
      {label}
    </span>
  );
}
