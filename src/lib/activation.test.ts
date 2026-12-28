import { describe, expect, it } from "vitest";
import { validateActivationVerification } from "./activation.server";

const TX = "9c3f2a10-4b7e-4f1a-9d2e-9b6a7c1e4a02";

/** Réponse exacte de GET /payments/{id}/verify/ (documentation SasPay). */
const verifySuccess = {
  message: "Payment transaction fetched successfully",
  id: TX,
  reference: "TXN-20260812-000512",
  transaction_type: "PAIEMENT",
  flow_direction: "INBOUND",
  description: "Activation de compte ADS — 2 000 FCFA",
  requested_amount: "2000.00",
  fee_charge_mode: "ADD_ON",
  client_fee: "30.00",
  debited_amount: "2030.00",
  net_amount: "2000.00",
  currency: "XOF",
  status: "SUCCESS",
};

describe("vérification du paiement d'activation (2 000 FCFA, XOF)", () => {
  it("accepte une relecture SasPay conforme : SUCCESS + 2 000 + XOF + référence exacte", () => {
    expect(validateActivationVerification(verifySuccess, TX)).toEqual({ ok: true });
  });

  it("refuse un statut différent de SUCCESS", () => {
    expect(validateActivationVerification({ ...verifySuccess, status: "PENDING" }, TX)).toEqual({ ok: false, reason: "STATUS_PENDING" });
    expect(validateActivationVerification({ ...verifySuccess, status: "FAILED" }, TX)).toEqual({ ok: false, reason: "STATUS_FAILED" });
  });

  it("refuse un montant demandé différent de 2 000 FCFA", () => {
    expect(validateActivationVerification({ ...verifySuccess, requested_amount: "1500.00" }, TX)).toEqual({ ok: false, reason: "AMOUNT_MISMATCH" });
    expect(validateActivationVerification({ ...verifySuccess, requested_amount: "5000.00" }, TX)).toEqual({ ok: false, reason: "AMOUNT_MISMATCH" });
  });

  it("ne confond pas le montant demandé avec le montant débité (frais ADD_ON)", () => {
    const avecFrais = { ...verifySuccess, requested_amount: "2000.00", debited_amount: "2030.00" };
    expect(validateActivationVerification(avecFrais, TX)).toEqual({ ok: true });
    const fraisEnMontant = { ...verifySuccess, requested_amount: "2030.00" };
    expect(validateActivationVerification(fraisEnMontant, TX)).toEqual({ ok: false, reason: "AMOUNT_MISMATCH" });
  });

  it("refuse une devise différente de XOF", () => {
    expect(validateActivationVerification({ ...verifySuccess, currency: "XAF" }, TX)).toEqual({ ok: false, reason: "CURRENCY_MISMATCH" });
    expect(validateActivationVerification({ ...verifySuccess, currency: "USD" }, TX)).toEqual({ ok: false, reason: "CURRENCY_MISMATCH" });
  });

  it("refuse une transaction qui n'est pas celle attendue", () => {
    expect(validateActivationVerification({ ...verifySuccess, id: "autre-txn" }, TX)).toEqual({ ok: false, reason: "REFERENCE_MISMATCH" });
  });

  it("accepte aussi le format « amount » (enveloppe data)", () => {
    const enveloppe = { data: { id: TX, status: "SUCCESS", amount: "2000.00", currency: "XOF" } };
    expect(validateActivationVerification(enveloppe, TX)).toEqual({ ok: true });
  });
});
