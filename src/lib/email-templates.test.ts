import { describe, expect, it } from "vitest";

import {
  accountActivatedEmail,
  adminAlertEmail,
  buyerOrderEmail,
  courseBuyerEmail,
  courseCreatorEmail,
  credentialsChangedEmail,
  dailyReportEmail,
  depositReceiptEmail,
  emailVerificationEmail,
  escapeHtml,
  formatDateTimeNiamey,
  formatFcfa,
  identityVerificationEmail,
  motivationEmail,
  newChatMessageEmail,
  newLoginEmail,
  passwordResetEmail,
  resolveUrl,
  sellerSaleEmail,
  sessionEndedEmail,
  shopStatusEmail,
  transferReceivedEmail,
  transferSentEmail,
  UNSUBSCRIBE_URL,
  welcomeEmail,
  withdrawalEmail,
  type EmailTemplate,
} from "./email-templates.server";

/* ------------------------------------------------------------------ */
/* Échantillons de tous les gabarits (structure commune)               */
/* ------------------------------------------------------------------ */

const SAMPLES: [string, EmailTemplate][] = [
  [
    "welcome",
    welcomeEmail({ name: "Aïcha", ctaUrl: "https://ads.example/dashboard" }),
  ],
  [
    "emailVerification",
    emailVerificationEmail({
      name: "Aïcha",
      verificationUrl: "https://ads.example/verify?token=abc123",
      expiresInHours: 24,
    }),
  ],
  [
    "newLogin",
    newLoginEmail({
      name: "Aïcha",
      date: new Date("2026-12-28T22:15:00Z"),
      device: "Android",
      browser: "Chrome Mobile",
    }),
  ],
  [
    "sessionEnded",
    sessionEndedEmail({ name: "Aïcha", date: new Date("2026-12-28T22:15:00Z") }),
  ],
  [
    "credentialsChangedPassword",
    credentialsChangedEmail({
      name: "Aïcha",
      changed: "password",
      date: new Date("2026-12-28T22:15:00Z"),
    }),
  ],
  [
    "credentialsChangedPin",
    credentialsChangedEmail({
      name: "Aïcha",
      changed: "pin",
      date: new Date("2026-12-28T22:15:00Z"),
    }),
  ],
  [
    "passwordReset",
    passwordResetEmail({
      name: "Aïcha",
      resetUrl: "https://ads.example/reset?token=xyz",
      expiresInMinutes: 60,
    }),
  ],
  [
    "depositConfirmed",
    depositReceiptEmail({
      name: "Aïcha",
      amount: 15000,
      reference: "TXN-20260812-000512",
      method: "SasPay",
      status: "confirmed",
      newBalance: 21500,
    }),
  ],
  [
    "depositPending",
    depositReceiptEmail({
      name: "Aïcha",
      amount: 15000,
      reference: "TXN-20260812-000512",
      method: "SasPay",
      status: "pending",
    }),
  ],
  [
    "withdrawalPending",
    withdrawalEmail({
      name: "Aïcha",
      amount: 10000,
      fees: 300,
      net: 9700,
      beneficiary: "+227 90 00 00 00",
      operator: "SasPay",
      reference: "WD-2026-0001",
      status: "pending",
    }),
  ],
  [
    "withdrawalRefused",
    withdrawalEmail({
      name: "Aïcha",
      amount: 10000,
      fees: 300,
      net: 9700,
      beneficiary: "+227 90 00 00 00",
      reference: "WD-2026-0001",
      status: "refused",
      refusalReason: "Nom du bénéficiaire non conforme au compte",
    }),
  ],
  [
    "transferSent",
    transferSentEmail({
      name: "Aïcha",
      amount: 5000,
      fees: 50,
      totalDebited: 5050,
      recipient: "Moussa Ibrahima",
      reference: "TR-2026-0002",
    }),
  ],
  [
    "transferReceived",
    transferReceivedEmail({
      name: "Aïcha",
      amount: 5000,
      sender: "Moussa Ibrahima",
      reference: "TR-2026-0002",
      newBalance: 12000,
    }),
  ],
  [
    "accountActivated",
    accountActivatedEmail({
      name: "Aïcha",
      amount: 2000,
      reference: "TXN-20260812-000999",
    }),
  ],
  [
    "sellerSale",
    sellerSaleEmail({
      sellerName: "Boutique Sahel",
      buyerName: "Karim",
      items: [
        { title: "Pagne tissé", quantity: 2, unitPrice: 5000 },
      ],
      delivery: "niamey",
      deliveryFee: 1000,
      netSeller: 10700,
    }),
  ],
  [
    "buyerOrder",
    buyerOrderEmail({
      buyerName: "Karim",
      orders: [
        {
          sellerName: "Boutique Sahel",
          items: [{ title: "Pagne tissé", quantity: 2, unitPrice: 5000 }],
        },
      ],
      total: 11000,
      deliveryMode: "niamey",
    }),
  ],
  [
    "courseBuyer",
    courseBuyerEmail({
      buyerName: "Karim",
      courseTitle: "Marketing WhatsApp pour artisans",
      amount: 10000,
      creatorShare: 8000,
      adsShare: 2000,
    }),
  ],
  [
    "courseCreator",
    courseCreatorEmail({
      creatorName: "Boutique Sahel",
      courseTitle: "Marketing WhatsApp pour artisans",
      amount: 10000,
      creatorShare: 8000,
      adsShare: 2000,
      buyerName: "Karim",
    }),
  ],
  [
    "shopSubmitted",
    shopStatusEmail({ ownerName: "Aïcha", shopName: "Boutique Sahel", status: "submitted" }),
  ],
  [
    "shopApproved",
    shopStatusEmail({ ownerName: "Aïcha", shopName: "Boutique Sahel", status: "approved" }),
  ],
  [
    "shopRefused",
    shopStatusEmail({
      ownerName: "Aïcha",
      shopName: "Boutique Sahel",
      status: "refused",
      refusalReason: "Photos de produits non conformes",
    }),
  ],
  [
    "identityReceived",
    identityVerificationEmail({ name: "Aïcha", status: "received" }),
  ],
  [
    "identityApproved",
    identityVerificationEmail({ name: "Aïcha", status: "approved" }),
  ],
  [
    "identityRefused",
    identityVerificationEmail({
      name: "Aïcha",
      status: "refused",
      refusalReason: "Selfie illisible",
    }),
  ],
  [
    "newChatMessage",
    newChatMessageEmail({
      recipientName: "Aïcha",
      senderName: "Moussa Ibrahima",
      preview: "Bonjour, votre produit est-il toujours disponible ?",
    }),
  ],
  [
    "motivationPublish",
    motivationEmail({ name: "Aïcha", kind: "publish_product" }),
  ],
  [
    "motivationProfile",
    motivationEmail({ name: "Aïcha", kind: "complete_profile" }),
  ],
  [
    "motivationShare",
    motivationEmail({ name: "Aïcha", kind: "share_shop" }),
  ],
  [
    "adminLogin",
    adminAlertEmail({
      kind: "admin_login",
      title: "Nouvelle connexion administrateur",
      body: "Connexion à l'espace admin détectée (membre 9c3f2a10…).",
    }),
  ],
  [
    "adminManualBalance",
    adminAlertEmail({
      kind: "manual_balance",
      title: "Ajustement manuel de solde : 50 000 FCFA",
      body: "Correction de doublon — Cible : Aïcha. Vérifiez cette opération dans le journal d'audit.",
      link: "/admin/audit",
    }),
  ],
  [
    "adminWithdrawal",
    adminAlertEmail({
      kind: "withdrawal_request",
      title: "Demande de retrait : 90 000 FCFA",
      body: "Un membre vient de demander un retrait via SasPay.",
      link: "/admin/withdrawals",
    }),
  ],
  [
    "adminIdentity",
    adminAlertEmail({
      kind: "identity_verification",
      title: "Nouvelle demande de vérification d'identité",
      body: "Un membre vient de soumettre ses documents.",
    }),
  ],
  [
    "adminShopValidation",
    adminAlertEmail({
      kind: "shop_validation",
      title: "Boutique soumise à validation",
      body: "Un membre vient de soumettre sa boutique.",
    }),
  ],
  [
    "adminCriticalReport",
    adminAlertEmail({
      kind: "critical_report",
      title: "Signalement critique",
      body: "Contenu suspect signalé par un membre sur une boutique.",
    }),
  ],
  [
    "dailyReport",
    dailyReportEmail({
      date: "dimanche 28 décembre 2026",
      revenue: 1250000,
      commissions: 250000,
      orders: 42,
      pendingValidations: 3,
      alerts: ["2 retraits en attente depuis plus de 24 h"],
    }),
  ],
];

describe("structure commune de tous les gabarits", () => {
  for (const [name, template] of SAMPLES) {
    it(`${name} : layout 600 px, en-tête, pied de page et versions html + texte`, () => {
      // Responsive : largeur max 600 px + tableaux HTML
      expect(template.html).toContain("max-width:600px");
      // En-tête de marque + badge typographique
      expect(template.html).toContain("ADS Plateforme Niger");
      // Pied de page fixe : rappel sécurité, support WhatsApp, fuseau horaire
      expect(template.html).toContain("code PIN");
      expect(template.html).toContain("+227 87 37 97 15");
      expect(template.html).toContain("Niamey");
      expect(template.html).toContain("UTC+1");
      // Compatibilité clients : ni JavaScript, ni police externe, ni schéma dangereux
      expect(template.html).not.toMatch(/<script/i);
      expect(template.html).not.toContain("javascript:");
      expect(template.html).not.toContain("@import");
      expect(template.html).not.toMatch(/fonts\.googleapis|\.woff2?/i);
      // Version texte brut propre : non vide, sans balise HTML
      expect(template.text.trim().length).toBeGreaterThan(0);
      expect(template.text).not.toContain("<");
      // Objet d'email : non vide, sur une seule ligne
      expect(template.subject.trim().length).toBeGreaterThan(0);
      expect(template.subject).not.toMatch(/[\r\n]/);
      // Le texte reprend le pied de page de sécurité
      expect(template.text).toContain(
        "ADS ne vous demandera jamais votre code PIN ni votre mot de passe.",
      );
    });
  }
});

describe("désinscription réservée aux emails de motivation / relance", () => {
  it("motivation : propose la désinscription (html + texte)", () => {
    for (const kind of [
      "publish_product",
      "complete_profile",
      "share_shop",
    ] as const) {
      const t = motivationEmail({ name: "Aïcha", kind });
      expect(t.html).toContain("Ne plus recevoir ces messages");
      expect(t.html).toContain(UNSUBSCRIBE_URL);
      expect(t.text).toContain(UNSUBSCRIBE_URL);
    }
  });

  it("emails de sécurité et reçus : aucun lien de désinscription", () => {
    const secured = [
      newLoginEmail({ name: "Aïcha", date: new Date("2026-12-28T22:15:00Z") }),
      passwordResetEmail({ name: "Aïcha", resetUrl: "https://ads.example/r" }),
      depositReceiptEmail({ name: "Aïcha", amount: 1000, status: "confirmed" }),
      transferReceivedEmail({ name: "Aïcha", amount: 1000, sender: "Moussa" }),
      adminAlertEmail({ kind: "admin_login", title: "T", body: "B" }),
    ];
    for (const t of secured) {
      expect(t.html).not.toContain("Ne plus recevoir ces messages");
      expect(t.text).not.toContain("Ne plus recevoir ces messages");
      expect(t.text).not.toContain("Vous recevez cet email car vous êtes membre");
    }
  });
});

describe("échappement et sécurité", () => {
  it("escapeHtml neutralise les charges XSS", () => {
    expect(escapeHtml('<script>alert("1")</script>')).toBe(
      "&lt;script&gt;alert(&quot;1&quot;)&lt;/script&gt;",
    );
    expect(escapeHtml("a'b&c\"d<e>f")).toBe(
      "a&#39;b&amp;c&quot;d&lt;e&gt;f",
    );
  });

  it("les noms et messages dynamiques sont échappés dans les emails", () => {
    const evil = '<img src=x onerror=alert(1)> "piège"';
    const t = newChatMessageEmail({ senderName: evil, preview: `Msg ${evil}` });
    expect(t.html).not.toContain('<img src=x');
    expect(t.html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(t.html).toContain("&quot;piège&quot;");
  });

  it("les références et motifs contenant du HTML sont échappés", () => {
    const t = withdrawalEmail({
      amount: 1000,
      status: "refused",
      refusalReason: "<b>Non conforme</b>",
      reference: "R<1>",
    });
    expect(t.html).not.toContain("<b>Non conforme</b>");
    expect(t.html).toContain("&lt;b&gt;Non conforme&lt;/b&gt;");
  });

  it("resolveUrl bloque les schémas dangereux et absolise les liens internes", () => {
    expect(resolveUrl("javascript:alert(1)")).toBe("");
    expect(resolveUrl("//evil.example/x")).toBe("");
    expect(resolveUrl("")).toBe("");
    expect(resolveUrl("https://ads.example/x")).toBe("https://ads.example/x");
    expect(resolveUrl("/admin/audit")).toContain("https://");
    expect(resolveUrl("/admin/audit")).toContain("/admin/audit");
  });

  it("un CTA avec URL dangereuse ne produit aucun bouton", () => {
    const t = emailVerificationEmail({
      name: "A",
      verificationUrl: "javascript:alert(1)",
    });
    expect(t.html).not.toContain('href="javascript');
  });

  it("l'objet est nettoyé : aucun saut de ligne ni caractère de contrôle", () => {
    const t = adminAlertEmail({
      kind: "critical_report",
      title: "Titre\r\ninjected: header",
      body: "B",
    });
    expect(t.subject).not.toMatch(/[\r\n]/);
    expect(t.subject).toContain("injected: header");
  });
});

describe("formatage", () => {
  it("formate les montants en FCFA avec séparateur de milliers", () => {
    expect(formatFcfa(1500)).toBe("1\u00A0500\u00A0FCFA");
    expect(formatFcfa(1250000)).toBe("1\u00A0250\u00A0000\u00A0FCFA");
    expect(formatFcfa(2000)).toBe("2\u00A0000\u00A0FCFA");
  });

  it("formate les dates en heure de Niamey (UTC+1)", () => {
    // 22:15 UTC = 23:15 à Niamey (UTC+1)
    const out = formatDateTimeNiamey(new Date("2026-12-28T22:15:00Z"));
    expect(out).toContain("28 décembre 2026");
    expect(out).toContain("23:15");
    expect(out).toContain("Niamey");
  });
});

describe("contenus spécifiques", () => {
  it("bienvenue : 3 étapes + bouton « Accéder à mon espace »", () => {
    const t = welcomeEmail({ name: "Aïcha" });
    expect(t.html).toContain("Accéder à mon espace");
    expect(t.html).toContain("Activer votre compte");
    expect(t.html).toContain("code PIN");
    expect(t.html).toContain("catalogue");
  });

  it("dépôt confirmé : montant, statut vert, nouveau solde", () => {
    const t = depositReceiptEmail({
      name: "Aïcha",
      amount: 15000,
      reference: "TXN-1",
      method: "SasPay",
      status: "confirmed",
      newBalance: 21500,
    });
    expect(t.subject).toBe("Dépôt confirmé — 15 000 FCFA");
    expect(t.html).toContain("Confirmé");
    expect(t.html).toContain("15\u00A0000\u00A0FCFA");
    expect(t.html).toContain("Nouveau solde");
    expect(t.html).toContain("21\u00A0500\u00A0FCFA");
  });

  it("dépôt en attente : statut orange, pas de nouveau solde", () => {
    const t = depositReceiptEmail({
      name: "Aïcha",
      amount: 15000,
      status: "pending",
    });
    expect(t.subject).toBe("Dépôt en attente — 15 000 FCFA");
    expect(t.html).toContain("En attente");
    expect(t.html).not.toContain("Nouveau solde");
  });

  it("retrait : frais 3 %, montant net, bénéficiaire, motif en cas de refus", () => {
    const refused = withdrawalEmail({
      amount: 10000,
      fees: 300,
      net: 9700,
      beneficiary: "+227 90 00 00 00",
      operator: "SasPay",
      reference: "WD-1",
      status: "refused",
      refusalReason: "Nom non conforme",
    });
    expect(refused.subject).toBe("Retrait refusé — 10 000 FCFA");
    expect(refused.html).toContain("Frais (3 %)");
    expect(refused.html).toContain("300\u00A0FCFA");
    expect(refused.html).toContain("9\u00A0700\u00A0FCFA");
    expect(refused.html).toContain("Motif du refus : Nom non conforme");
    expect(refused.html).toContain("Refusé");
    expect(refused.html).toContain("SasPay — +227 90 00 00 00");

    const pending = withdrawalEmail({
      amount: 10000,
      status: "pending",
    });
    expect(pending.subject).toBe("Demande de retrait reçue — 10 000 FCFA");
    expect(pending.html).toContain("En attente");
  });

  it("transferts : expéditeur (frais 1 %) et bénéficiaire", () => {
    const sent = transferSentEmail({
      amount: 5000,
      fees: 50,
      totalDebited: 5050,
      recipient: "Moussa Ibrahima",
      reference: "TR-1",
    });
    expect(sent.subject).toBe("Transfert envoyé — 5 000 FCFA");
    expect(sent.html).toContain("Frais (1 %)");
    expect(sent.html).toContain("Moussa Ibrahima");
    expect(sent.text).toContain("Moussa Ibrahima");

    const received = transferReceivedEmail({
      amount: 5000,
      sender: "Moussa Ibrahima",
      reference: "TR-1",
      newBalance: 12000,
    });
    expect(received.subject).toBe("Vous avez reçu 5 000 FCFA");
    expect(received.html).toContain("Montant reçu");
    expect(received.html).toContain("Moussa Ibrahima");
    expect(received.html).toContain("Nouveau solde");
  });

  it("activation : montant serveur, référence, statut activé", () => {
    const t = accountActivatedEmail({
      name: "Aïcha",
      amount: 2000,
      reference: "TXN-9",
    });
    expect(t.subject).toBe("Compte activé — Carte virtuelle ADS");
    expect(t.html).toContain("2\u00A0000\u00A0FCFA");
    expect(t.html).toContain("Activé");
    expect(t.html).toContain("TXN-9");
  });

  it("vente vendeur : article, acheteur, livraison Niamey, net vendeur", () => {
    const t = sellerSaleEmail({
      sellerName: "Boutique Sahel",
      buyerName: "Karim",
      items: [{ title: "Pagne tissé", quantity: 2, unitPrice: 5000 }],
      delivery: "niamey",
      deliveryFee: 1000,
      netSeller: 10700,
    });
    expect(t.subject).toBe("Nouvelle vente — 10 700 FCFA");
    expect(t.html).toContain("Pagne tissé ×2");
    expect(t.html).toContain("Livraison Niamey");
    expect(t.html).toContain("1\u00A0000\u00A0FCFA");
    expect(t.html).toContain("10\u00A0700\u00A0FCFA");
    expect(t.html).toContain("Karim");
    expect(t.html).toContain("Voir la commande");
  });

  it("commande acheteur : groupement par vendeur + total payé", () => {
    const t = buyerOrderEmail({
      buyerName: "Karim",
      orders: [
        {
          sellerName: "Boutique Sahel",
          items: [{ title: "Pagne tissé", quantity: 2, unitPrice: 5000 }],
        },
        {
          sellerName: "Atelier Zinder",
          items: [{ title: "Cuir naturel", quantity: 1, unitPrice: 6000 }],
        },
      ],
      total: 17000,
      deliveryMode: "regions",
    });
    expect(t.subject).toBe("Commande confirmée — 17 000 FCFA");
    expect(t.html).toContain("Boutique Sahel — Pagne tissé ×2");
    expect(t.html).toContain("Atelier Zinder — Cuir naturel ×1");
    expect(t.html).toContain("Livraison régions");
    expect(t.html).toContain("Suivre ma commande");
  });

  it("formation acheteur et créateur : répartition 80 % / 20 %", () => {
    const buyer = courseBuyerEmail({
      buyerName: "Karim",
      courseTitle: "Marketing WhatsApp",
      amount: 10000,
      creatorShare: 8000,
      adsShare: 2000,
    });
    expect(buyer.html).toContain("Part créateur (80 %)");
    expect(buyer.html).toContain("Part ADS (20 %)");
    expect(buyer.html).toContain("8\u00A0000\u00A0FCFA");
    expect(buyer.html).toContain("Commencer la formation");

    const creator = courseCreatorEmail({
      creatorName: "Boutique Sahel",
      courseTitle: "Marketing WhatsApp",
      amount: 10000,
      creatorShare: 8000,
      adsShare: 2000,
      buyerName: "Karim",
    });
    expect(creator.subject).toBe("Nouvelle vente de formation — 8 000 FCFA");
    expect(creator.html).toContain("Votre part (80 %)");
    expect(creator.html).toContain("Karim");
  });

  it("boutique : trois statuts avec motifs éventuels", () => {
    const submitted = shopStatusEmail({
      ownerName: "Aïcha",
      shopName: "Boutique Sahel",
      status: "submitted",
    });
    expect(submitted.subject).toBe("Boutique soumise : Boutique Sahel");
    expect(submitted.html).toContain("En examen");
    expect(submitted.html).toContain("Gérer ma boutique");

    const refused = shopStatusEmail({
      ownerName: "Aïcha",
      shopName: "Boutique Sahel",
      status: "refused",
      refusalReason: "Photos non conformes",
    });
    expect(refused.subject).toBe("Boutique refusée : Boutique Sahel");
    expect(refused.html).toContain("Motif du refus : Photos non conformes");
  });

  it("vérification d'identité : accusé, badge activé, refus avec re-envoi", () => {
    const received = identityVerificationEmail({ name: "Aïcha", status: "received" });
    expect(received.subject).toContain("documents reçus");
    const approved = identityVerificationEmail({ name: "Aïcha", status: "approved" });
    expect(approved.subject).toBe("Badge Vérifié activé");
    expect(approved.html).toContain("badge Vérifié");
    const refused = identityVerificationEmail({
      name: "Aïcha",
      status: "refused",
      refusalReason: "Selfie illisible",
    });
    expect(refused.html).toContain("Renvoyer mes documents");
    expect(refused.html).toContain("Motif du refus : Selfie illisible");
  });

  it("chat : aperçu tronqué et expéditeur visibles", () => {
    const long = "Message très long ".repeat(20);
    const t = newChatMessageEmail({
      senderName: "Moussa Ibrahima",
      preview: long,
    });
    expect(t.subject).toBe("Nouveau message de Moussa Ibrahima");
    expect(t.html).toContain("Moussa Ibrahima");
    expect(t.html).toContain(long.slice(0, 90));
    expect(t.html).toContain("Répondre dans ADS");
  });

  it("motivation : ultra-court, un bouton, sujet distinct par type", () => {
    const subjects = new Set(
      (["publish_product", "complete_profile", "share_shop"] as const).map(
        (kind) => motivationEmail({ name: "Aïcha", kind }).subject,
      ),
    );
    expect(subjects.size).toBe(3);
    const t = motivationEmail({ name: "Aïcha", kind: "publish_product" });
    expect(t.html).toContain("Publier un produit");
  });

  it("alertes admin : barre d'alerte et boutons de contrôle par type", () => {
    const login = adminAlertEmail({
      kind: "admin_login",
      title: "Nouvelle connexion administrateur",
      body: "Connexion détectée.",
    });
    expect(login.subject).toBe(
      "[ADS Admin] Nouvelle connexion admin — Nouvelle connexion administrateur",
    );
    // Version HTML : l'apostrophe est échappée (&#39;), les accents restent littéraux
    expect(login.html).toContain("Sécuriser l&#39;accès");
    expect(login.html).toContain("espace administration détectée");
    // Version texte : libellés complets lisibles
    expect(login.text).toContain("Sécuriser l'accès");
    expect(login.text).toContain("Connexion à l'espace administration détectée");

    const critical = adminAlertEmail({
      kind: "critical_report",
      title: "Signalement critique",
      body: "Contenu suspect.",
    });
    expect(critical.html).toContain("Priorité haute");
    expect(critical.html).toContain("Ouvrir le signalement");

    const withdrawal = adminAlertEmail({
      kind: "withdrawal_request",
      title: "Demande de retrait : 90 000 FCFA",
      body: "Retrait à contrôler.",
    });
    expect(withdrawal.html).toContain("Contrôler la demande");
    expect(withdrawal.html).toContain("/admin/withdrawals");

    const manual = adminAlertEmail({
      kind: "manual_balance",
      title: "Ajustement manuel de solde : 50 000 FCFA",
      body: "Correction.",
    });
    expect(manual.html).toContain("Vérifier le journal d&#39;audit");
    expect(manual.text).toContain("Vérifier le journal d'audit");

    const identity = adminAlertEmail({
      kind: "identity_verification",
      title: "Nouvelle demande de vérification d'identité",
      body: "Documents soumis.",
    });
    expect(identity.html).toContain("Vérifier la pièce");

    const shop = adminAlertEmail({
      kind: "shop_validation",
      title: "Boutique soumise à validation",
      body: "À examiner.",
    });
    expect(shop.html).toContain("Valider la boutique");
  });

  it("rapport quotidien : grille de 4 indicateurs + encart alertes", () => {
    const t = dailyReportEmail({
      date: "dimanche 28 décembre 2026",
      revenue: 1250000,
      commissions: 250000,
      orders: 42,
      pendingValidations: 3,
      alerts: ["2 retraits en attente"],
    });
    expect(t.subject).toBe("Rapport quotidien ADS — dimanche 28 décembre 2026");
    // Le HTML échappe l'apostrophe de « Chiffre d'affaires » : on la vérifie en texte brut,
    // le reste des libellés (sans apostrophe) directement en HTML.
    expect(t.text).toContain("Chiffre d'affaires");
    expect(t.html).toContain("Commissions ADS");
    expect(t.html).toContain("Commandes du jour");
    expect(t.html).toContain("Validations en attente");
    // La grille KPI utilise des espaces sécables (robustesse 360 px)
    expect(t.html).toContain("1 250 000 FCFA");
    expect(t.html).toContain("Alertes prioritaires");
    expect(t.html).toContain("2 retraits en attente");
    expect(t.html).toContain("Ouvrir le tableau de bord admin");
  });

  it("rapport quotidien sans alertes : message par défaut rassurant", () => {
    const t = dailyReportEmail({
      date: "lundi 29 décembre 2026",
      revenue: 0,
      commissions: 0,
      orders: 0,
      pendingValidations: 0,
      alerts: [],
    });
    expect(t.text).toContain("Aucune alerte prioritaire aujourd'hui.");
  });
});
