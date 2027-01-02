import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  new URL("../../drizzle/migrations/0019_fix_selected_security_findings.sql", import.meta.url),
  "utf8",
);
const sqlCart = readFileSync(
  new URL("../../drizzle/migrations/0021_smart_cart_stock.sql", import.meta.url),
  "utf8",
);
const sqlChat = readFileSync(
  new URL("../../drizzle/migrations/0022_secure_chat_and_public_contacts.sql", import.meta.url),
  "utf8",
);

function section(start: string, end: string) {
  const from = sql.indexOf(start);
  const to = sql.indexOf(end, from);
  expect(from).toBeGreaterThanOrEqual(0);
  expect(to).toBeGreaterThan(from);
  return sql.slice(from, to);
}

function sectionOf(source: string, start: string, end: string) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  expect(from).toBeGreaterThanOrEqual(0);
  expect(to).toBeGreaterThan(from);
  return source.slice(from, to);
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

describe("panier — validation serveur de la commande", () => {
  const checkout = sectionOf(
    sqlCart,
    "CREATE OR REPLACE FUNCTION public.checkout_cart",
    "REVOKE ALL ON FUNCTION public.checkout_cart",
  );

  it("est réservée aux utilisateurs authentifiés (jamais anon)", () => {
    expect(checkout).toContain("IF v_buyer IS NULL THEN");
    expect(sqlCart).toContain(
      "REVOKE ALL ON FUNCTION public.checkout_cart(jsonb, jsonb) FROM PUBLIC, anon",
    );
    expect(sqlCart).toContain(
      "GRANT EXECUTE ON FUNCTION public.checkout_cart(jsonb, jsonb) TO authenticated",
    );
  });

  it("vérifie le stock de façon atomique avant de débiter", () => {
    expect(checkout).toContain("FOR UPDATE");
    expect(checkout).toContain("WHERE id = v_pid AND stock_qty >= v_qty");
    expect(checkout).toContain("RAISE EXCEPTION 'Stock insuffisant");
  });

  it("empêche l’auto-achat (et donc l’auto-commission)", () => {
    expect(checkout).toContain("IF v_prod.seller_id = v_buyer THEN");
    expect(checkout).toContain("Impossible d''acheter votre propre produit");
  });

  it("recalcule les montants côté serveur avec la commission ADS de 20 %", () => {
    expect(checkout).toContain("v_amount := round(v_prod.price * v_qty, 2)");
    expect(checkout).toContain("round(v_amount * 20 / 100, 2)");
  });

  it("facture la livraison UNE seule fois par vendeur physique, 0 pour le numérique", () => {
    expect(checkout).toContain("NOT (v_prod.seller_id = ANY (v_billed_sellers))");
    expect(checkout).toContain("v_prod.product_type = 'physical'");
  });

  it("refuse la vente en rupture pour l’achat unitaire au solde", () => {
    const recordSale = sectionOf(
      sqlCart,
      "CREATE OR REPLACE FUNCTION public.record_sale",
      "REVOKE EXECUTE ON FUNCTION public.record_sale",
    );
    expect(recordSale).toContain("WHERE id = _product_id AND stock_qty >= 1");
    expect(recordSale).toContain("Rupture de stock");
  });

  it("expose stock_qty dans products_publics sans jamais exposer file_url", () => {
    const view = sectionOf(sqlCart, "CREATE OR REPLACE VIEW public.products_publics", "GRANT SELECT");
    expect(view).toContain("stock_qty");
    expect(view).toContain("WHERE status = 'active'");
    expect(view).not.toContain("file_url");
  });

  it("contraint le stock à rester positif ou NULL", () => {
    expect(sqlCart).toContain("CHECK (stock_qty >= 0)");
  });
});

describe("chat interne — profils publics et accès strict", () => {
  it("expose uniquement id, nom, avatar et numéro de membre — jamais de données privées", () => {
    const fn = sectionOf(
      sqlChat,
      "CREATE OR REPLACE FUNCTION public.get_public_member_profiles",
      "REVOKE ALL ON FUNCTION public.get_public_member_profiles",
    );
    for (const safe of ["'id', p.id", "'full_name', p.full_name", "'avatar_url', p.avatar_url", "'member_number', p.member_number"]) {
      expect(fn).toContain(safe);
    }
    for (const forbidden of ["email", "phone", "balance", "role", "password"]) {
      expect(fn.toLowerCase()).not.toContain(`'${forbidden}'`);
    }
  });

  it("réserve get_public_member_profiles aux utilisateurs authentifiés", () => {
    expect(sqlChat).toContain("REVOKE ALL ON FUNCTION public.get_public_member_profiles(uuid[]) FROM PUBLIC, anon");
    expect(sqlChat).toContain("GRANT EXECUTE ON FUNCTION public.get_public_member_profiles(uuid[]) TO authenticated");
  });

  it("limite conversations et messages aux seuls participants (ou admin aal2)", () => {
    expect(sqlChat).toContain("auth.uid() IN (user_a_id, user_b_id)");
    expect(sqlChat).toContain("FOR SELECT TO authenticated");
    expect(sqlChat).toContain("sender_id = auth.uid()");
  });

  it("ne permet la modification d’un message que via la colonne read_at", () => {
    expect(sqlChat).toContain("REVOKE UPDATE ON public.chat_messages FROM authenticated");
    expect(sqlChat).toContain("GRANT UPDATE (read_at) ON public.chat_messages TO authenticated");
  });

  it("le numéro WhatsApp des vendeurs n’est plus lisible par les visiteurs", () => {
    expect(sqlChat).toContain("REVOKE SELECT (whatsapp) ON public.boutiques FROM anon");
  });
});
