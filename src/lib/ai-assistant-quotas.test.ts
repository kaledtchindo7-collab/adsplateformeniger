import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ASSISTANT_MAX_QUESTIONS,
  ASSISTANT_SUPPORT_PHONE,
  QUOTA_EXCEEDED_MESSAGE,
  quotaMessage,
  remainingQuestions,
} from "./ai-assistant-quotas";

describe("quota de l'assistant IA — 10 questions maximum", () => {
  it("affiche le compteur restant", () => {
    expect(remainingQuestions(0)).toBe(10);
    expect(remainingQuestions(3)).toBe(7);
    expect(remainingQuestions(9)).toBe(1);
  });

  it("refuse la 11e question : 0 restante dès 10 questions posées", () => {
    expect(remainingQuestions(10)).toBe(0);
    expect(remainingQuestions(42)).toBe(0);
    expect(remainingQuestions(-5)).toBe(10);
    expect(remainingQuestions(2.9)).toBe(8);
  });

  it("le message de blocage invite à contacter le support ADS WhatsApp", () => {
    expect(ASSISTANT_MAX_QUESTIONS).toBe(10);
    expect(ASSISTANT_SUPPORT_PHONE).toBe("+227 87 37 97 15");
    expect(QUOTA_EXCEEDED_MESSAGE).toContain("+227 87 37 97 15");
    expect(quotaMessage(0)).toContain("support ADS");
    expect(quotaMessage(7)).toBe("7 / 10 questions restantes");
  });
});

describe("quota appliqué et persisté côté serveur", () => {
  const fns = readFileSync(new URL("./ai-assistant.functions.ts", import.meta.url), "utf8");

  it("compte les questions « user » en base avant de répondre", () => {
    expect(fns).toContain('eq("role", "user")');
    expect(fns).toContain("used >= ASSISTANT_MAX_QUESTIONS");
  });

  it("refus serveur au-delà du quota avec le message de support", () => {
    expect(fns).toContain("throw new Error(QUOTA_EXCEEDED_MESSAGE)");
  });

  it("persiste chaque question ET chaque réponse côté serveur", () => {
    expect(fns).toContain('from("ai_assistant_messages").insert');
    expect(fns).toContain('role: "user"');
    expect(fns).toContain('role: "assistant"');
  });

  it("le prompt ne cite plus Yelen Pay ni le dépôt à 4 % (obsolètes)", () => {
    expect(fns).toContain("Ne cite jamais Yelen Pay");
    expect(fns).toContain("Khaled Tchindo");
  });

  it("consignes de confidentialité strictes dans le prompt", () => {
    expect(fns).toContain("Confidentialité stricte");
    expect(fns).toContain("codes PIN");
    expect(fns).toContain("ne sont jamais transmises dans le contexte");
  });
});
