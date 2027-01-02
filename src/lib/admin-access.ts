export const ADMIN_IDLE_MS = 15 * 60 * 1000;

export function adminIdleExpired(lastActivity: number, now: number): boolean {
  return now - lastActivity >= ADMIN_IDLE_MS;
}

export function adminAccessDecision(hasRole: boolean, aal: string | null): "denied" | "verify" | "allowed" {
  if (!hasRole) return "denied";
  return aal === "aal2" ? "allowed" : "verify";
}

export type LoginAttemptResult = { allowed: boolean; retry_after?: number };
export type PasswordLoginResult =
  | { ok: true; accessToken: string; refreshToken: string }
  | { ok: false; message: string };

export async function runPasswordLogin(deps: {
  check: () => Promise<LoginAttemptResult>;
  signIn: () => Promise<{ session: { access_token: string; refresh_token: string } | null; credentialFailure: boolean; errorMessage: string | null }>;
  failure: () => Promise<LoginAttemptResult>;
  success: () => Promise<void>;
}): Promise<PasswordLoginResult> {
  const locked = (retry: number | undefined): PasswordLoginResult => ({
    ok: false,
    message: `Trop de tentatives. Réessayez dans ${Math.max(1, Math.ceil((retry ?? 900) / 60))} minutes.`,
  });
  const allowed = await deps.check();
  if (!allowed.allowed) return locked(allowed.retry_after);
  const result = await deps.signIn();
  if (!result.session) {
    if (result.credentialFailure) {
      const failure = await deps.failure();
      if (!failure.allowed) return locked(failure.retry_after);
    }
    return { ok: false, message: result.errorMessage ?? "Connexion impossible. Réessayez." };
  }
  await deps.success();
  return { ok: true, accessToken: result.session.access_token, refreshToken: result.session.refresh_token };
}