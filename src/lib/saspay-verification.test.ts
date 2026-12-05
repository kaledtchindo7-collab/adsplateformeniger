import { describe, expect, it } from "vitest";
import { validateSaspaySuccess } from "./saspay.server";

const expected = { providerId: "pay_123", amount: 5000, currency: "XOF" };
const success = { data: { id: "pay_123", status: "SUCCESS", amount: "5000.00", currency: "XOF" } };

describe("vérification stricte SasPay", () => {
  it("accepte un paiement réussi avec référence, montant et devise exacts", () => {
    expect(validateSaspaySuccess(success, expected)).toEqual({ ok: true, status: "SUCCESS" });
  });

  it("refuse un montant différent même si SasPay indique SUCCESS", () => {
    const result = validateSaspaySuccess({ data: { ...success.data, amount: "4999.00" } }, expected);
    expect(result).toMatchObject({ ok: false, reason: "AMOUNT_MISMATCH" });
  });

  it("refuse une devise différente", () => {
    const result = validateSaspaySuccess({ data: { ...success.data, currency: "XAF" } }, expected);
    expect(result).toMatchObject({ ok: false, reason: "CURRENCY_MISMATCH" });
  });

  it("refuse une référence différente", () => {
    const result = validateSaspaySuccess({ data: { ...success.data, id: "pay_other" } }, expected);
    expect(result).toMatchObject({ ok: false, reason: "REFERENCE_MISMATCH" });
  });

  it("refuse de créditer un paiement encore en attente", () => {
    const result = validateSaspaySuccess({ data: { ...success.data, status: "PENDING" } }, expected);
    expect(result).toMatchObject({ ok: false, status: "PENDING" });
  });

  it("applique le même contrôle strict au montant net d’un payout", () => {
    const payout = { data: { payout_id: "pay_123", status: "SUCCESS", amount: "970.00", currency: "XOF" } };
    expect(validateSaspaySuccess(payout, { providerId: "pay_123", amount: 970, currency: "XOF" })).toEqual({ ok: true, status: "SUCCESS" });
    expect(validateSaspaySuccess(payout, { providerId: "pay_123", amount: 1000, currency: "XOF" })).toMatchObject({ ok: false, reason: "AMOUNT_MISMATCH" });
  });
});
