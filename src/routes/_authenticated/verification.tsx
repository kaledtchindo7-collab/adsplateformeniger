import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  BadgeCheck, Clock, XCircle, ShieldCheck, UploadCloud, FileText, Camera, Briefcase, Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { PageHeader } from "@/components/PageHeader";
import { SubmitButton } from "@/components/SubmitButton";
import {
  getMyVerification,
  submitIdentityVerification,
} from "@/lib/identity-verif.functions";

export const Route = createFileRoute("/_authenticated/verification")({
  component: VerificationPage,
});

type Status = "pending" | "approved" | "refused";

interface VerificationRow {
  status: Status;
  reason: string | null;
  doc_type: string;
  created_at: string;
  decided_at: string | null;
}

const DOC_TYPES = [
  { value: "cni", label: "Carte d'identité (CNI)" },
  { value: "passeport", label: "Passeport" },
  { value: "permis", label: "Permis de conduire" },
];

const MAX_SIZE = 5 * 1024 * 1024;

async function uploadDoc(userId: string, kind: string, file: File): Promise<string> {
  if (file.size > MAX_SIZE) throw new Error(`Fichier trop lourd (max 5 Mo) : ${kind}`);
  const ext = (file.name.split(".").pop() ?? "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${userId}/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from("identity-docs").upload(path, file, {
    cacheControl: "3600",
    upsert: false,
  });
  if (error) throw new Error(`Envoi impossible (${kind}) : ${error.message}`);
  return path;
}

function VerificationPage() {
  const { user } = useAuth();
  const [row, setRow] = useState<VerificationRow | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [docType, setDocType] = useState("cni");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docBackFile, setDocBackFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [isSeller, setIsSeller] = useState(false);
  const [activityFile, setActivityFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getMyVerification();
      setUnavailable(res.unavailable);
      setRow((res.verification as VerificationRow | null) ?? null);
    } catch {
      setUnavailable(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !user) return;
    if (!docFile) return toast.error("Ajoutez la photo de votre pièce d'identité (recto).");
    if (!docBackFile) return toast.error("Ajoutez la photo du verso de votre pièce.");
    if (!selfieFile) return toast.error("Ajoutez votre selfie de vérification.");
    if (!consent) return toast.error("Votre accord est requis pour l'examen de vos documents.");
    if (isSeller && !activityFile) return toast.error("Ajoutez votre justificatif d'activité (vendeur).");
    setBusy(true);
    try {
      const [docPath, docBackPath, selfiePath] = await Promise.all([
        uploadDoc(user.id, "piece", docFile),
        uploadDoc(user.id, "piece-verso", docBackFile),
        uploadDoc(user.id, "selfie", selfieFile),
      ]);
      const activityPath = isSeller && activityFile ? await uploadDoc(user.id, "activite", activityFile) : null;
      await submitIdentityVerification({
        data: {
          doc_type: docType,
          doc_path: docPath,
          doc_back_path: docBackPath,
          selfie_path: selfiePath,
          activity_path: activityPath,
          consent: true,
        },
      });
      toast.success("Documents envoyés. Examen sous 48 h.");
      setDocFile(null);
      setDocBackFile(null);
      setSelfieFile(null);
      setActivityFile(null);
      setIsSeller(false);
      setConsent(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Envoi impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <PageHeader title="Vérification d'identité" />

      <div className="mx-auto max-w-xl space-y-4 px-4 py-4">
        {/* Aperçu du badge */}
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">
          <BadgeCheck className="h-8 w-8 shrink-0 text-primary" />
          <div>
            <h2 className="text-sm font-bold text-foreground">Badge Vérifié</h2>
            <p className="text-xs text-muted-foreground">
              Le badge Vérifié rassure vos acheteurs. Il n'est jamais attribué automatiquement :
              un administrateur examine vos documents.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-8 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : unavailable ? (
          <div className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
            Le parcours de vérification sera actif dès la prochaine mise à jour de la base de
            données. Réessayez dans quelques instants.
          </div>
        ) : row?.status === "approved" ? (
          <div className="flex items-start gap-3 rounded-2xl border border-success/50 bg-success/10 p-4">
            <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-success" />
            <div>
              <h3 className="text-sm font-bold text-success">Votre compte est vérifié</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Le badge Vérifié apparaît désormais à côté de votre nom sur ADS.
              </p>
            </div>
          </div>
        ) : row?.status === "pending" ? (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-400/50 bg-amber-400/10 p-4">
            <Clock className="mt-0.5 h-6 w-6 shrink-0 text-amber-400" />
            <div>
              <h3 className="text-sm font-bold text-amber-400">Documents en cours d'examen</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Un administrateur examine vos documents sous 48 h. Vous recevrez une notification dès la décision.
              </p>
            </div>
          </div>
        ) : (
          <>
            {row?.status === "refused" && (
              <div className="rounded-2xl border border-destructive/50 bg-destructive/10 p-4">
                <div className="flex items-start gap-3">
                  <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-destructive" />
                  <div>
                    <h3 className="text-sm font-bold text-destructive">Demande refusée</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Motif : {row.reason ?? "non précisé"}. Vous pouvez soumettre à nouveau des documents.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={submit} className="space-y-4 rounded-2xl border border-border bg-card p-4">
              <div>
                <label htmlFor="doc_type" className="mb-1 block text-xs font-semibold text-muted-foreground">
                  Type de pièce d'identité
                </label>
                <select
                  id="doc_type"
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm font-medium text-foreground"
                >
                  {DOC_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>

              <FileField
                id="doc"
                label="Photo ou scan de la pièce (recto)"
                icon={<FileText className="h-5 w-5" />}
                accept="image/*,.pdf"
                file={docFile}
                onChange={setDocFile}
              />
              <FileField
                id="doc-back"
                label="Photo ou scan de la pièce (verso)"
                icon={<FileText className="h-5 w-5" />}
                accept="image/*,.pdf"
                file={docBackFile}
                onChange={setDocBackFile}
              />
              <FileField
                id="selfie"
                label="Selfie de vérification (vous tenant la pièce)"
                icon={<Camera className="h-5 w-5" />}
                accept="image/*"
                file={selfieFile}
                onChange={setSelfieFile}
              />

              {/* Accord explicite pour l'examen des documents */}
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-background p-3 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-input bg-background accent-[#FF6B35]"
                />
                <span>
                  J'accepte que mes documents d'identité (carte recto, verso et selfie) soient
                  examinés par les administrateurs ADS, uniquement pour la vérification de mon
                  compte. Ils sont stockés de manière privée et jamais publiés.
                </span>
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={isSeller}
                  onChange={(e) => setIsSeller(e.target.checked)}
                  className="h-4 w-4 rounded border-input bg-background accent-[#FF6B35]"
                />
                Je suis vendeur : je fournis un justificatif d'activité
              </label>
              {isSeller && (
                <FileField
                  id="activity"
                  label="Justificatif d'activité (registre, facture, photo boutique…)"
                  icon={<Briefcase className="h-5 w-5" />}
                  accept="image/*,.pdf"
                  file={activityFile}
                  onChange={setActivityFile}
                />
              )}

              <SubmitButton
                busy={busy}
                disabled={!consent}
                className="h-12 w-full rounded-lg bg-primary text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              >
                <UploadCloud className="h-4 w-4" />
                {busy ? "Envoi sécurisé…" : "Envoyer mes documents"}
              </SubmitButton>

              <p className="text-center text-[11px] text-muted-foreground">
                Stockage 100 % privé. Seuls les administrateurs ADS peuvent consulter vos
                documents, via des liens temporaires, jamais publics.
              </p>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

function FileField({
  id,
  label,
  icon,
  accept,
  file,
  onChange,
}: {
  id: string;
  label: string;
  icon: React.ReactNode;
  accept: string;
  file: File | null;
  onChange: (f: File | null) => void;
}) {
  return (
    <div>
      <span className="mb-1 block text-xs font-semibold text-muted-foreground">{label}</span>
      <label
        htmlFor={id}
        className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-input bg-background px-3 py-3 text-sm text-muted-foreground transition hover:border-primary/60 hover:text-foreground"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary">{icon}</span>
        <span className="min-w-0 flex-1 truncate">{file ? file.name : "Choisir un fichier (max 5 Mo)"}</span>
        {file && <span className="shrink-0 text-xs font-semibold text-success">Prêt</span>}
      </label>
      <input
        id={id}
        type="file"
        accept={accept}
        required={false}
        className="sr-only"
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
      />
    </div>
  );
}
