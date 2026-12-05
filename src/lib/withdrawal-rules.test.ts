import { describe, expect, it } from "vitest";
import { withdrawalAmounts, withdrawalCapExceeded, WITHDRAWAL_DAILY_CAP } from "./withdrawal-rules";

describe("règles de retrait ADS", () => {
  it("retient exactement 3 % de frais et calcule le net", () => {
    expect(withdrawalAmounts(10_000)).toEqual({ fee: 300, net: 9_700 });
  });

  it("autorise une demande qui atteint exactement le plafond de 90 000 FCFA", () => {
    expect(WITHDRAWAL_DAILY_CAP).toBe(90_000);
    expect(withdrawalCapExceeded(90_000, 0)).toBe(false);
    expect(withdrawalCapExceeded(30_000, 60_000)).toBe(false);
  });

  it("bloque le dépassement du plafond journalier, demandes précédentes incluses", () => {
    expect(withdrawalCapExceeded(90_001, 0)).toBe(true);
    expect(withdrawalCapExceeded(30_001, 60_000)).toBe(true);
  });
});
