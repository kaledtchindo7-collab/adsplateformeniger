import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { normalizePhoneE164 } from "./phone";

const sql = readFileSync(
  new URL("../../drizzle/migrations/0025_telephone_unique.sql", import.meta.url),
  "utf8",
);

describe("normalisation E.164 du téléphone", () => {
  it("nettoie espaces, tirets et points avec indicatif", () => {
    expect(normalizePhoneE164("+227 90 12-34.56")).toBe("+22790123456");
    expect(normalizePhoneE164("+22790123456")).toBe("+22790123456");
  });

  it("convertit le préfixe international 00 en +", () => {
    expect(normalizePhoneE164("0022790123456")).toBe("+22790123456");
  });

  it("complète un numéro nigérien local à 8 chiffres avec +227", () => {
    expect(normalizePhoneE164("90123456")).toBe("+22790123456");
    expect(normalizePhoneE164("090123456")).toBe("+22790123456");
  });

  it("conserve les autres indicatifs internationaux", () => {
    expect(normalizePhoneE164("+2250707070707")).toBe("+2250707070707");
    expect(normalizePhoneE164("227 90 12 34 56")).toBe("+22790123456");
  });

  it("refuse les entrées invalides (null, jamais de numéro inventé)", () => {
    expect(normalizePhoneE164("")).toBeNull();
    expect(normalizePhoneE164("abc")).toBeNull();
    expect(normalizePhoneE164("+227")).toBeNull();
    expect(normalizePhoneE164("+0123456789")).toBeNull();
  });
});

describe("unicité du téléphone en base (migration 0025)", () => {
  it("normalise côté SQL à l'identique : indicatif Niger, format +E.164", () => {
    expect(sql).toContain("'227' || v_local");
    expect(sql).toContain("'+' || v_digits");
  });

  it("index unique sur le numéro normalisé (NULL autorisés)", () => {
    expect(sql).toContain("CREATE UNIQUE INDEX IF NOT EXISTS profiles_phone_e164_unique");
    expect(sql).toContain("WHERE phone IS NOT NULL");
  });

  it("dédouble sans casser les comptes : le plus ancien garde le numéro", () => {
    expect(sql).toContain("(q.created_at, q.id) < (p.created_at, p.id)");
    expect(sql).toContain("SET phone = NULL");
  });

  it("toute écriture future est normalisée automatiquement (trigger)", () => {
    expect(sql).toContain("BEFORE INSERT OR UPDATE OF phone ON public.profiles");
    expect(sql).toContain("NEW.phone := public.normalize_phone(NEW.phone)");
  });

  it("is_phone_taken ne renvoie qu'un booléen — aucune fuite d'email ni de nom", () => {
    expect(sql).toContain("RETURNS boolean");
    expect(sql).not.toMatch(/RETURN\s.*(email|full_name|SELECT\s\*)/i);
  });

  it("contrôle accessible avant l'inscription (anon inclus)", () => {
    expect(sql).toContain(
      "GRANT EXECUTE ON FUNCTION public.is_phone_taken(text) TO anon, authenticated",
    );
  });
});
