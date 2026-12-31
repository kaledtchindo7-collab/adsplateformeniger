import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { generateReceipt } from "@/lib/receipt";
import { Loader2 } from "lucide-react";
import { BackArrow } from "@/components/BackArrow";
import { ReasonDialog } from "@/components/ReasonDialog";

export const Route = createFileRoute("/_authenticated/admin/withdrawals")({
  component: WithdrawalsPage,
});

type Status = "pending" | "processing" | "approved" | "rejected";
interface Row {
  id: string;
  user_id: string;
  amount: number;
  method: string;
  destination: string;
  status: Status;
  rejection_reason: string | null;
  created_at: string;
  profile: { full_name: string | null; phone: string | null } | null;
}

function WithdrawalsPage() {
  const [tab, setTab] = useState<Status>("pending");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Row | null>(null);

  const load = useCallback(async () => {
    setRows(null);
    const { data, error } = await supabase
      .from("withdrawal_requests")
      .select(
        "id,user_id,amount,method,destination,status,rejection_reason,created_at,profile:profiles(full_name,phone)",
      )
      .eq("status", tab)
      .order("created_at", { ascending: false })
      .limit(200);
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

  async function approve(id: string) {
    setBusy(id);
    const { error } = await supabase.rpc("approve_withdrawal", { _id: id });
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success("Retrait approuvé");
    load();
  }

  async function reject(row: Row, reason: string) {
    // Le motif vient de la modale intégrée (ReasonDialog).
    setBusy(row.id);
    const { error } = await supabase.rpc("reject_withdrawal", { _id: row.id, _reason: reason });
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success("Retrait rejeté et remboursé");
    setRejectTarget(null);
    load();
  }

  const colors: Record<Status, string> = {
    pending: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    processing: "bg-blue-500/15 text-blue-400 border-blue-500/30",
    approved: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    rejected: "bg-red-500/15 text-red-400 border-red-500/30",
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="mb-1 flex items-center gap-1">
        <BackArrow fallback="/admin" />
        <h1 className="font-display text-2xl font-extrabold">Retraits</h1>
      </div>
      <p className="text-sm text-muted-foreground mb-6">
        Le montant est débité dès la demande. Un rejet rembourse automatiquement.
      </p>

      <div className="inline-flex rounded-lg bg-muted p-1 text-sm mb-4 flex-wrap">
        {(["pending", "processing", "approved", "rejected"] as Status[]).map((s) => (
          <button
            key={s}
            onClick={() => setTab(s)}
            className={`px-4 py-1.5 rounded-md font-medium capitalize transition ${tab === s ? "bg-background shadow" : ""}`}
          >
            {s === "pending"
              ? "En attente"
              : s === "processing"
                ? "En cours"
                : s === "approved"
                  ? "Approuvés"
                  : "Rejetés"}
          </button>
        ))}
      </div>

      {rows === null ? (
        <div className="text-sm text-muted-foreground">Chargement...</div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          Aucun retrait
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card/60">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left">Utilisateur</th>
                <th className="px-4 py-3 text-right">Montant</th>
                <th className="px-4 py-3 text-left">Méthode</th>
                <th className="px-4 py-3 text-left">Destination</th>
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-left">Statut</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-border/60">
                  <td className="px-4 py-3 font-medium">{r.profile?.full_name ?? "—"}</td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {Number(r.amount).toLocaleString("fr-FR")} FCFA
                  </td>
                  <td className="px-4 py-3 capitalize">{r.method}</td>
                  <td className="px-4 py-3 font-mono text-xs">{r.destination}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {new Date(r.created_at).toLocaleString("fr-FR")}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${colors[r.status]}`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {r.status === "pending" || r.status === "processing" ? (
                      <>
                        <button
                          disabled={busy === r.id}
                          onClick={() => approve(r.id)}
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
                          kind: "withdrawal",
                          id: r.id,
                          date: r.created_at,
                          amount: Number(r.amount),
                          status: r.status,
                          userName: r.profile?.full_name,
                          userPhone: r.profile?.phone,
                          method: r.method,
                          destination: r.destination,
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

      {/* Modale de refus intégrée (remplace prompt()) */}
      {rejectTarget && (
        <ReasonDialog
          key={rejectTarget.id}
          open
          title="Rejeter ce retrait ?"
          description="Le membre sera remboursé du montant demandé."
          busy={busy === rejectTarget.id}
          onConfirm={(reason) => void reject(rejectTarget, reason)}
          onClose={() => setRejectTarget(null)}
        />
      )}
    </div>
  );
}
