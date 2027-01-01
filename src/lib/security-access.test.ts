import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  new URL("../../drizzle/migrations/0019_fix_selected_security_findings.sql", import.meta.url),
  "utf8",
);

function section(start: string, end: string) {
  const from = sql.indexOf(start);
  const to = sql.indexOf(end, from);
  expect(from).toBeGreaterThanOrEqual(0);
  expect(to).toBeGreaterThan(from);
  return sql.slice(from, to);
}

describe("protections d’accès ADS", () => {
  it("exige un achat payé, la gratuité, le créateur ou un admin pour lire un cours", () => {
    const policy = section(
      'DROP POLICY IF EXISTS "Lecture des cours actifs"',
      "-- Un administrateur ne peut pas créditer",
    );
    expect(policy).toContain("FOR SELECT TO authenticated");
    expect(policy).toContain("f.gratuite OR f.creator_id = (select auth.uid())");
    expect(policy).toContain("o.status = 'paid'");
  });

  it("interdit à un administrateur d’approuver son propre dépôt", () => {
    const fn = section(
      "CREATE OR REPLACE FUNCTION public.approve_payment",
      "REVOKE EXECUTE ON FUNCTION public.approve_payment",
    );
    expect(fn).toContain("IF v_pay.user_id = v_reviewer THEN");
  });

  it("interdit à un administrateur d’approuver son propre retrait", () => {
    const fn = section(
      "CREATE OR REPLACE FUNCTION public.approve_withdrawal",
      "REVOKE EXECUTE ON FUNCTION public.approve_withdrawal",
    );
    expect(fn).toContain("IF v_wd.user_id = v_reviewer THEN");
  });

  it("interdit à l’acheteur de recevoir la commission de son propre achat", () => {
    const fn = section(
      "CREATE OR REPLACE FUNCTION public.record_sale",
      "REVOKE EXECUTE ON FUNCTION public.record_sale",
    );
    expect(fn).toContain("v_reseller_id IS NOT NULL AND v_reseller_id = v_buyer");
    expect(fn).toContain("IF v_reseller_share > 0 AND v_reseller_id IS NOT NULL THEN");
  });
});
