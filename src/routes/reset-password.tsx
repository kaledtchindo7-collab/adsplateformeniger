import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/reset-password")({
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Supabase puts the recovery token in the URL hash and signs the user in
    // briefly so updateUser() can change the password.
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
      else {
        // hash may not be processed yet
        setTimeout(() => {
          supabase.auth.getSession().then(({ data: d2 }) => setReady(!!d2.session));
        }, 500);
      }
    });
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password.length < 8) {
      toast.error("Mot de passe : 8 caractères minimum");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Mot de passe mis à jour");
    navigate({ to: "/dashboard" });
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-border/60 bg-card/80 p-8">
        <h1 className="font-display text-xl font-extrabold text-center">Nouveau mot de passe</h1>
        {!ready ? (
          <p className="mt-4 text-sm text-center text-muted-foreground">
            Vérification du lien de récupération...
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-3">
            <input name="password" type="password" required minLength={8} maxLength={72}
              placeholder="Nouveau mot de passe"
              className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm" />
            <button disabled={busy} className="w-full rounded-lg bg-hero py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
              {busy ? "Mise à jour..." : "Valider"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
