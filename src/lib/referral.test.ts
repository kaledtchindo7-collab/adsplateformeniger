import { describe, expect, it } from "vitest";
import { cleanReferralCode, initialAuthView, referralFromSearch } from "./referral";

describe("code parrain — nettoyage", () => {
  it("trim et convertit en majuscules", () => {
    expect(cleanReferralCode("  ads-00042 ")).toBe("ADS-00042");
    expect(cleanReferralCode("abc123")).toBe("ABC123");
  });
  it("accepte une valeur vide (champ facultatif)", () => {
    expect(cleanReferralCode("")).toBe("");
    expect(cleanReferralCode("   ")).toBe("");
    expect(cleanReferralCode(null)).toBe("");
    expect(cleanReferralCode(undefined)).toBe("");
  });
  it("ne transforme rien d'autre (le format est validé côté base)", () => {
    expect(cleanReferralCode("Ads 042")).toBe("ADS 042");
  });
});

describe("code parrain — préremplissage depuis l'URL", () => {
  it("lit et nettoie le paramètre ?ref=", () => {
    expect(referralFromSearch("?ref=ads-00042")).toBe("ADS-00042");
    expect(referralFromSearch("?ref=%20abc%20")).toBe("ABC");
  });
  it("renvoie une chaîne vide sans paramètre ou sans code", () => {
    expect(referralFromSearch("")).toBe("");
    expect(referralFromSearch("?email=a@b.cd")).toBe("");
    expect(referralFromSearch("?ref=")).toBe("");
    expect(referralFromSearch("?ref=%20%20")).toBe("");
  });
});

describe("code parrain — onglet d'ouverture", () => {
  it("ouvre l'onglet inscription quand un code est présent dans l'URL", () => {
    expect(initialAuthView("ADS-00042")).toBe("signup");
  });
  it("reste sur la connexion sans code parrain", () => {
    expect(initialAuthView("")).toBe("login");
  });
});
