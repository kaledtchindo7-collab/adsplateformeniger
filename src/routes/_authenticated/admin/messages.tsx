import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2, Send, Mail } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/admin/messages")({
  component: MessagesPage,
});

type Audience = "all" | "user";
type RpcResult = { data: unknown; error: { message: string } | null };
// Le nom de la fonction n'existe pas encore dans les types générés : appel volontairement non typé
const rpc = supabase.rpc.bind(supabase) as unknown as (fn: string, args: Record<string, unknown>) => Promise<RpcResult>;

const TITLE_MAX = 80;
const BODY_MAX = 600;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function MessagesPage() {
  const [audience, setAudience] = useState<Audience>("all");
  const [userId, setUserId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [activeUsers, setActiveUsers] = useState<number | null>(null);

  useEffect(() => {
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("status", "active")
      .then(({ count, error }) => setActiveUsers(error ? null : count));
  }, []);

  const userOk = audience === "all" || UUID.test(userId.trim());
  const valid = title.trim().length >= 3 && body.trim().length >= 5 && userOk;

  async function send() {
    if (!valid || busy) return;
    setBusy(true);
    const { data, error } = await rpc("admin_send_notification", {
      _audience: audience,
      _user_id: audience === "user" ? userId.trim() : null,
      _title: title.trim(),
      _body: body.trim(),
      _link: link.trim() || null,
    });
    setBusy(false);
    setConfirm(false);
    if (error) return toast.error(error.message);
    const n = Number(data ?? 0);
    toast.success(n > 0 ? `Message envoyé à ${n} utilisateur${n > 1 ? "s" : ""}` : "Aucun destinataire trouvé");
    if (n > 0) { setTitle(""); setBody(""); setLink(""); setUserId(""); }
  }

  const target = audience === "all"
    ? `tous les comptes actifs${activeUsers != null ? ` (${activeUsers})` : ""}`
    : "l'utilisateur indiqué";

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary"><Mail className="h-5 w-5" /></div>
        <div>
          <div className="flex items-center gap-1"><BackArrow fallback="/admin" /><h1 className="text-2xl font-bold">Messages</h1></div>
          <p className="text-sm text-muted-foreground">Apparaissent dans la cloche de notifications des destinataires.</p>
        </div>
      </div>

      <section className="space-y-4 rounded-xl border border-border bg-card p-4">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Destinataires</legend>
          <div className="flex flex-wrap gap-2">
            {([["all", "Tous les comptes actifs"], ["user", "Un utilisateur"]] as const).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={audience === k} onClick={() => setAudience(k)}
                className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${audience === k ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/60"}`}>
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        {audience === "user" && (
          <div>
            <input value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="Identifiant de l'utilisateur (UUID)" aria-label="Identifiant de l'utilisateur"
              className="w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-base sm:text-sm" />
            {userId && !userOk && <p className="mt-1 text-xs text-destructive">Identifiant invalide.</p>}
          </div>
        )}

        <div>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={TITLE_MAX} placeholder="Titre" aria-label="Titre"
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-base sm:text-sm" />
          <p className="mt-1 text-right text-xs text-muted-foreground">{title.length}/{TITLE_MAX}</p>
        </div>
        <div>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={BODY_MAX} rows={4} placeholder="Message" aria-label="Message"
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-base sm:text-sm" />
          <p className="mt-1 text-right text-xs text-muted-foreground">{body.length}/{BODY_MAX}</p>
        </div>
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Lien (facultatif), par exemple /store" aria-label="Lien"
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-base sm:text-sm" />

        <Button type="button" disabled={!valid || busy} onClick={() => setConfirm(true)}><Send className="h-4 w-4" />Envoyer…</Button>
      </section>

      <Dialog open={confirm} onOpenChange={(o) => !busy && setConfirm(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Envoyer ce message ?</DialogTitle>
            <DialogDescription>Il sera envoyé à {target}. L'envoi ne peut pas être annulé.</DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border border-border bg-background p-4">
            <p className="break-words font-semibold">{title.trim()}</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{body.trim()}</p>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirm(false)}>Modifier</Button>
            <Button type="button" disabled={busy} onClick={send}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Envoyer maintenant
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
