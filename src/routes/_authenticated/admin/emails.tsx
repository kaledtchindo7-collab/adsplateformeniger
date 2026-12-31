import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { BackArrow } from "@/components/BackArrow";
import { getEmailPreviews, type EmailPreviewItem } from "@/lib/email-previews.functions";
import { AlertTriangle, CheckCircle2, Loader2, Mail } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/emails")({
  head: () => ({
    meta: [{ title: "Aperçus emails — Admin ADS Niger" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminEmailsPage,
});

type PreviewsResult = Awaited<ReturnType<typeof getEmailPreviews>>;

const CATEGORIES = [
  "Tous",
  "A · Sécurité du compte",
  "B · Finance",
  "C · E-commerce",
  "D · Engagement",
  "E · Admin",
] as const;

function AdminEmailsPage() {
  const loadPreviews = useServerFn(getEmailPreviews);
  const [data, setData] = useState<PreviewsResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("Tous");
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<"html" | "text">("html");

  useEffect(() => {
    loadPreviews()
      .then((r) => {
        setData(r);
        setSelected(r.previews[0]?.key ?? null);
      })
      .catch(() => setFailed(true));
  }, [loadPreviews]);

  const previews = useMemo(() => {
    if (!data) return [];
    return category === "Tous"
      ? data.previews
      : data.previews.filter((p) => p.category === category);
  }, [data, category]);

  const current: EmailPreviewItem | undefined = useMemo(
    () => previews.find((p) => p.key === selected) ?? previews[0],
    [previews, selected],
  );

  const missing = data?.missing;

  return (
    <div className="min-h-screen p-4 pb-24 sm:p-6">
      <div className="mb-6 flex items-center gap-1">
        <BackArrow fallback="/admin" />
        <h1 className="font-display text-2xl font-extrabold">Aperçus des emails</h1>
      </div>

      {/* Note : variables d'environnement manuelles encore absentes */}
      <div className="mb-6 rounded-xl border border-border bg-card/60 p-4">
        <p className="flex items-center gap-2 text-sm font-bold">
          <Mail className="h-4 w-4 text-primary" />
          Configuration des envois réels
        </p>
        {missing ? (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            <EnvVar
              label="RESEND_API_KEY"
              ok={!missing.resendKey}
              hint="Clé Resend — service d'envoi"
            />
            <EnvVar
              label="ALERT_EMAIL_TO"
              ok={!missing.alertEmailTo}
              hint="Boîte admin destinataire des alertes"
            />
            <EnvVar
              label="ALERT_EMAIL_FROM"
              ok={!missing.alertEmailFrom}
              hint="Expéditeur sur domaine vérifié Resend"
            />
            <EnvVar
              label="TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID"
              ok={!missing.telegram}
              hint="Optionnel — alertes Telegram"
            />
            <EnvVar
              label="ADMIN_WHATSAPP_WEBHOOK_URL"
              ok={!missing.whatsappWebhook}
              hint="Optionnel — webhook WhatsApp admin"
            />
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Chargement de la configuration…</p>
        )}
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
          Tant que ces variables ne sont pas définies dans les secrets Lovable, les emails ne
          partent pas réellement : aucune erreur n'apparaît côté membre, les envois sont ignorés
          silencieusement. Les alertes restent conservées dans la table admin_alerts. Le domaine
          d'expéditeur doit être vérifié chez Resend.
        </p>
      </div>

      {/* Filtres par catégorie */}
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtrer par catégorie">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            aria-pressed={category === c}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              category === c
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:border-primary/60 hover:text-foreground"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {failed ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 p-8 text-center text-sm"
        >
          Aperçus indisponibles (accès réservé aux administrateurs).
        </div>
      ) : !data ? (
        <div className="grid place-items-center rounded-xl border border-dashed border-border p-12 text-sm text-muted-foreground">
          <Loader2 className="mb-2 h-5 w-5 animate-spin" />
          Chargement des 19 gabarits…
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          {/* Liste des gabarits */}
          <nav aria-label="Liste des gabarits" className="space-y-1.5">
            {previews.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setSelected(p.key)}
                aria-current={current?.key === p.key ? "true" : undefined}
                className={`w-full rounded-lg border px-3 py-2.5 text-left transition ${
                  current?.key === p.key
                    ? "border-primary bg-primary/10"
                    : "border-border bg-card hover:border-primary/50"
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold text-primary">{p.key}</span>
                  <span className="text-[10px] text-muted-foreground">
                    {p.category.split(" · ")[0]}
                  </span>
                </span>
                <span className="mt-0.5 block text-sm font-semibold text-foreground">
                  {p.title}
                </span>
              </button>
            ))}
          </nav>

          {/* Aperçu */}
          {current && (
            <div className="min-w-0">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground">
                    {current.key} — {current.title}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    Objet : {current.subject}
                  </p>
                </div>
                <div
                  className="flex overflow-hidden rounded-lg border border-border"
                  role="group"
                  aria-label="Mode d'aperçu"
                >
                  {(["html", "text"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      aria-pressed={mode === m}
                      className={`px-3 py-1.5 text-xs font-semibold transition ${mode === m ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground"}`}
                    >
                      {m === "html" ? "HTML" : "Texte"}
                    </button>
                  ))}
                </div>
              </div>
              {mode === "html" ? (
                <iframe
                  title={`Aperçu HTML ${current.key}`}
                  srcDoc={current.html}
                  className="h-[720px] w-full rounded-xl border border-border bg-white"
                  sandbox=""
                />
              ) : (
                <pre className="h-[720px] w-full overflow-auto whitespace-pre-wrap rounded-xl border border-border bg-card p-4 font-mono text-[11px] leading-relaxed text-foreground">
                  {current.text}
                </pre>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function EnvVar({ label, ok, hint }: { label: string; ok: boolean; hint: string }) {
  return (
    <li
      className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${ok ? "border-success/40 bg-success/10" : "border-amber-500/40 bg-amber-500/10"}`}
    >
      {ok ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
      ) : (
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
      )}
      <span>
        <span className="font-mono font-bold text-foreground">{label}</span>
        <span className="mt-0.5 block text-muted-foreground">
          {ok ? "Configurée" : `À définir — ${hint}`}
        </span>
      </span>
    </li>
  );
}
