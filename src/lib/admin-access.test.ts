import { describe, expect, it, vi } from "vitest";
import { adminAccessDecision, adminIdleExpired, ADMIN_IDLE_MS, runPasswordLogin } from "./admin-access";
import { requireAdminRole } from "./admin-guard";

describe("accès administrateur", () => {
  it("refuse un membre même avec double authentification", () => {
    expect(adminAccessDecision(false, "aal2")).toBe("denied");
  });
  it("dirige un administrateur non vérifié vers le code", () => {
    expect(adminAccessDecision(true, "aal1")).toBe("verify");
  });
  it("autorise uniquement un admin avec aal2", () => {
    expect(adminAccessDecision(true, "aal2")).toBe("allowed");
  });
  it("déconnecte après exactement quinze minutes d’inactivité", () => {
    expect(adminIdleExpired(1000, 1000 + ADMIN_IDLE_MS - 1)).toBe(false);
    expect(adminIdleExpired(1000, 1000 + ADMIN_IDLE_MS)).toBe(true);
  });
  it("refuse un appel serveur si la base ne confirme pas rôle et MFA", async () => {
    await expect(requireAdminRole({ rpc: vi.fn().mockResolvedValue({ data: false, error: null }) }, "member")).rejects.toThrow("double authentification");
  });
  it("autorise un appel serveur après confirmation de la base", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    await requireAdminRole({ rpc }, "admin");
    expect(rpc).toHaveBeenCalledWith("is_admin", { _user_id: "admin" });
  });
});

describe("compteur de connexion ADS", () => {
  function harness() {
    let failures = 0;
    let now = 0;
    let until = 0;
    const check = vi.fn(async () => ({ allowed: now >= until, retry_after: (until - now) / 1000 }));
    const signIn = vi.fn(async () => ({ session: null, credentialFailure: true, errorMessage: "Email ou mot de passe incorrect." }));
    const failure = vi.fn(async () => {
      if (now >= until && until > 0) failures = 0;
      failures++;
      if (failures === 5) until = now + 900_000;
      return check();
    });
    const success = vi.fn(async () => { failures = 0; until = 0; });
    return { deps: { check, signIn, failure, success }, advance: () => { now += 900_000; } };
  }
  it("bloque au cinquième échec puis ne contacte plus le service de connexion", async () => {
    const { deps } = harness();
    for (let i = 0; i < 4; i++) expect(await runPasswordLogin(deps)).toEqual({ ok: false, message: "Email ou mot de passe incorrect." });
    expect(await runPasswordLogin(deps)).toEqual({ ok: false, message: "Trop de tentatives. Réessayez dans 15 minutes." });
    await runPasswordLogin(deps);
    expect(deps.signIn).toHaveBeenCalledTimes(5);
  });
  it("reprend après quinze minutes sans prolonger le verrouillage", async () => {
    const { deps, advance } = harness();
    for (let i = 0; i < 5; i++) await runPasswordLogin(deps);
    advance();
    expect(await runPasswordLogin(deps)).toEqual({ ok: false, message: "Email ou mot de passe incorrect." });
    expect(deps.signIn).toHaveBeenCalledTimes(6);
  });
  it("efface le compteur après une connexion réussie", async () => {
    const { deps } = harness();
    const signIn = vi.fn(async () => ({ session: { access_token: "test-only-access", refresh_token: "test-only-refresh" }, credentialFailure: false, errorMessage: null }));
    expect((await runPasswordLogin({ ...deps, signIn })).ok).toBe(true);
    expect(deps.success).toHaveBeenCalledOnce();
    expect(deps.failure).not.toHaveBeenCalled();
  });
  it("ne compte pas une panne réseau comme un mot de passe erroné", async () => {
    const { deps } = harness();
    const signIn = vi.fn(async () => ({ session: null, credentialFailure: false, errorMessage: "Service indisponible" }));
    expect(await runPasswordLogin({ ...deps, signIn })).toEqual({ ok: false, message: "Service indisponible" });
    expect(deps.failure).not.toHaveBeenCalled();
  });
});