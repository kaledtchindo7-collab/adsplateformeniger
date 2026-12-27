import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  BadgeCheck, Clock, FileText, Camera, Briefcase, ExternalLink, Check, X, Loader2, Inbox, RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/PageHeader";
import { SubmitButton } from "@/components/SubmitButton";
import {
  getVerificationDocUrl,
  decideIdentityVerification,
} from "@/lib/identity-verif.functions";

export const Route = createFileRoute("/_authenticated/admin/verifications")({
  component: AdminVerificationsPage,
});

interface VerificationRow {
  id: string;
  user_id: string;
  doc_type: string;
  doc_path: string;
  doc_back_path: string | null;
  selfie_path: string;
  activity_path: string | null;
  status: "pending" | "approved" | "refused";
  reason: string | null;
  created_at: string;
  profiles?: { full_name: string | null; member_number: number | null } | null;
}

const DOC_TYPE_LABELS: Record<string, string> = {
  cni: "Carte d'identité",
  passeport: "Passeport",
  permis: "Permis de conduire",
};

function AdminVerificationsPage() {
  const [rows, setRows] = useState<VerificationRow[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refuseId, setRefuseId] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("identity_verifications")
      .select("id,user_id,doc_type,doc_path,doc_back_path,selfie_path,activity_path,status,reason,created_at,profiles!identity_verifications_user_id_fkey(full_name,member_number)")
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(50);
    if (error) {
      setUnavailable(true);
      setRows([]);
    } else {
      setUnavailable(false);
      setRows((data as unknown as VerificationRow[]) ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function openDoc(path: string) {
    try {
      const res = await getVerificationDocUrl({ data: { file_path: path } });
      window.open(res.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lien indisponible");
    }
  }

  async function decide(id: string, decision: "approve" | "refuse", why?: string) {
    if (busyId) return;
    setBusyId(id);
    try {
      await decideIdentityVerification({
        data: { verification_id: id, decision, reason: why ?? undefined },
      });
      toast.success(decision === "approve" ? "Badge Vérifié attribué. Le membre est notifié." : "Refus envoyé avec motif.");
      setRefuseId(null);
      setReason("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action impossible");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        title="Documents & Badges Vérifiés"
        action={
          <button
            type="button"
            onClick={() => void load()}
            aria-label="Rafraîchir"
            className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        }
      />

      <div className="mx-auto max-w-3xl space-y-3 px-4 py-4">
        {unavailable ? (
          <div className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
            La file de vérification sera active dès l'application de la migration de base de
            données (table `identity_verifications`).
          </div>
        ) : rows === null ? (
          <div className="flex justify-center py-10 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <Inbox className="h-10 w-10 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">Aucune demande en attente.</p>
          </div>
        ) : (
          rows.map((r) => (
            <article key={r.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold text-foreground">
                    {r.profiles?.full_name ?? "Membre"}
                    {r.profiles?.member_number != null && (
                      <span className="ml-2 font-mono text-[11px] font-normal text-muted-foreground">
                        ADS-{String(r.profiles.member_number).padStart(5, "0")}
                      </span>
                    )}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {DOC_TYPE_LABELS[r.doc_type] ?? r.doc_type} · Demande du{" "}
                    {new Date(r.created_at).toLocaleString("fr-FR")}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-400/15 px-2 py-1 text-[10px] font-bold text-amber-400">
                  <Clock className="h-3 w-3" />En attente
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                <DocButton onClick={() => void openDoc(r.doc_path)} label="Pièce (recto)" icon={<FileText className="h-4 w-4" />} />
                {r.doc_back_path ? (
                  <DocButton onClick={() => void openDoc(r.doc_back_path as string)} label="Pièce (verso)" icon={<FileText className="h-4 w-4" />} />
                ) : null}
                <DocButton onClick={() => void openDoc(r.selfie_path)} label="Selfie" icon={<Camera className="h-4 w-4" />} />
                {r.activity_path ? (
                  <DocButton onClick={() => void openDoc(r.activity_path as string)} label="Activité" icon={<Briefcase className="h-4 w-4" />} />
                ) : null}
              </div>

              {refuseId === r.id ? (
                <div className="mt-3 space-y-2 rounded-xl border border-border bg-background p-3">
                  <label htmlFor={`reason-${r.id}`} className="block text-xs font-semibold text-muted-foreground">
                    Motif du refus (obligatoire, communiqué au membre)
                  </label>
                  <textarea
                    id={`reason-${r.id}`}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={2}
                    maxLength={600}
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                    placeholder="Ex. : photo illisible, nom ne correspondant pas…"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => { setRefuseId(null); setReason(""); }}
                      className="rounded-lg border border-input px-3 py-2 text-xs font-semibold text-foreground hover:bg-accent"
                    >
                      Annuler
                    </button>
                    <SubmitButton
                      busy={busyId === r.id}
                      onClick={() => void decide(r.id, "refuse", reason.trim() || undefined)}
                      className="rounded-lg bg-destructive text-xs font-bold text-destructive-foreground hover:bg-destructive/90"
                    >
                      <X className="h-4 w-4" />Confirmer le refus
                    </SubmitButton>
                  </div>
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <SubmitButton
                    busy={busyId === r.id}
                    onClick={() => void decide(r.id, "approve")}
                    className="rounded-lg bg-success text-xs font-bold text-success-foreground hover:bg-success/90"
                  >
                    <Check className="h-4 w-4" />Approuver
                  </SubmitButton>
                  <button
                    type="button"
                    onClick={() => setRefuseId(r.id)}
                    disabled={busyId === r.id}
                    className="rounded-lg border border-destructive/60 px-3 py-2 text-xs font-bold text-destructive transition hover:bg-destructive/10 disabled:opacity-50"
                  >
                    Refuser
                  </button>
                </div>
              )}
            </article>
          ))
        )}

        <p className="flex items-center justify-center gap-1.5 pt-2 text-center text-[11px] text-muted-foreground">
          <BadgeCheck className="h-3.5 w-3.5" />
          Les documents s'ouvrent via des liens temporaires de 5 minutes, jamais publics.
        </p>
      </div>
    </div>
  );
}

function DocButton({ onClick, label, icon }: { onClick: () => void; label: string; icon: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground transition hover:border-primary/60"
    >
      {icon}{label}<ExternalLink className="h-3 w-3 text-muted-foreground" />
    </button>
  );
}
