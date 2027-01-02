import { createClient } from "@supabase/supabase-js";
import { getRequestIP, setResponseHeader } from "@tanstack/react-start/server";
import { runPasswordLogin, type LoginAttemptResult } from "./admin-access";

export async function performPasswordLogin(input: { email: string; password: string }) {
  setResponseHeader("Cache-Control", "no-store");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Service de connexion indisponible");
  // Ignore les en-têtes IP fournis par le visiteur (X-Forwarded-For).
  const ip = getRequestIP({ xForwardedFor: false }) ?? "unknown";
  const args = { _email: input.email.toLowerCase(), _ip: ip };
  const auth = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (resource, init) => {
      const headers = new Headers(init?.headers);
      if (headers.get("Authorization") === `Bearer ${key}` && key.startsWith("sb_")) headers.delete("Authorization");
      headers.set("apikey", key);
      return fetch(resource, { ...init, headers });
    } },
  });
  const attempt = async (name: "check_login_allowed" | "record_login_failure"): Promise<LoginAttemptResult> => {
    const { data, error } = await supabaseAdmin.rpc(name, args);
    if (error) throw new Error("Protection de connexion indisponible. Réessayez plus tard.");
    return zAttempt(data);
  };
  return runPasswordLogin({
    check: () => attempt("check_login_allowed"),
    signIn: async () => {
      const { data, error } = await auth.auth.signInWithPassword(input);
      return {
        session: data.session,
        credentialFailure: error?.code === "invalid_credentials",
        errorMessage: error?.code === "email_not_confirmed"
          ? "Confirmez d’abord votre email."
          : error?.code === "invalid_credentials"
            ? "Email ou mot de passe incorrect."
            : "Connexion indisponible. Réessayez plus tard.",
      };
    },
    failure: () => attempt("record_login_failure"),
    success: async () => {
      const { error } = await supabaseAdmin.rpc("record_login_success", args);
      if (error) throw new Error("Protection de connexion indisponible");
    },
  });
}

function zAttempt(value: unknown): LoginAttemptResult {
  if (!value || typeof value !== "object" || !("allowed" in value) || typeof value.allowed !== "boolean") {
    throw new Error("Protection de connexion indisponible");
  }
  return { allowed: value.allowed, ...( "retry_after" in value && typeof value.retry_after === "number" ? { retry_after: value.retry_after } : {}) };
}