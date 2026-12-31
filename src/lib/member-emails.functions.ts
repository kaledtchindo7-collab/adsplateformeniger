import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Emails transactionnels déclenchés depuis l'application.
 * Tous sont « meilleure effort » : ils ne renvoient JAMAIS d'erreur vers le
 * client (l'expérience du membre ne doit pas dépendre du service email).
 * Les envois serveur pur (webhooks SasPay, activation) se branchent
 * directement dans member-emails.server.ts.
 */

type EmailOutcome = { ok: boolean };

// ---------------------------------------------------------------------------
// A1 — Bienvenue (après inscription)
// ---------------------------------------------------------------------------
export const sendWelcomeEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<EmailOutcome> => {
    try {
      const { welcomeEmail } = await import("@/lib/email-templates.server");
      const { sendMemberEmail } = await import("@/lib/member-emails.server");
      const { data: profile } = await context.supabase
        .from("profiles")
        .select("full_name")
        .eq("id", context.userId)
        .maybeSingle();
      const name = (profile as { full_name?: string | null } | null)?.full_name ?? "nouveau membre";
      const sent = await sendMemberEmail(context.userId, welcomeEmail({ name }));
      return { ok: sent };
    } catch {
      return { ok: false };
    }
  });

// ---------------------------------------------------------------------------
// B7 — Dépôt confirmé (validation admin d'un dépôt Yelen Pay)
// ---------------------------------------------------------------------------
const depositSchema = z.object({
  userId: z.string().uuid(),
  amount: z.number().positive().max(1_000_000),
  reference: z.string().max(120).optional(),
  method: z.string().max(60).optional(),
});

export const sendDepositApprovedEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => depositSchema.parse(d))
  .handler(async ({ data, context }): Promise<EmailOutcome> => {
    try {
      // L'appelant doit être le membre lui-même ou un administrateur.
      if (data.userId !== context.userId) {
        const { data: roles } = await context.supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", context.userId);
        const isAdmin = (roles ?? []).some(
          (r: { role: string }) => r.role === "admin" || r.role === "super_admin",
        );
        if (!isAdmin) return { ok: false };
      }
      const { sendDepositEmail } = await import("@/lib/member-emails.server");
      const sent = await sendDepositEmail({
        userId: data.userId,
        amount: data.amount,
        status: "confirmed",
        reference: data.reference,
        method: data.method ?? "Yelen Pay",
      });
      return { ok: sent };
    } catch {
      return { ok: false };
    }
  });

// ---------------------------------------------------------------------------
// B9 — Transfert entre membres (expéditeur connecté)
// ---------------------------------------------------------------------------
const transferSchema = z.object({
  recipientId: z.string().uuid(),
  recipientName: z.string().max(120),
  amount: z.number().positive().max(1_000_000),
  fee: z.number().min(0),
});

export const sendTransferEmails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => transferSchema.parse(d))
  .handler(async ({ data, context }): Promise<EmailOutcome> => {
    try {
      // Anti-usurpation : un transfert réel de l'appelant vers ce destinataire
      // doit exister dans les 10 dernières minutes (lecture RLS : ses propres lignes).
      const { data: tx } = await context.supabase
        .from("wallet_transactions")
        .select("id")
        .eq("user_id", context.userId)
        .eq("type", "transfer")
        .eq("related_id", data.recipientId)
        .eq("amount", -data.amount)
        .gte("created_at", new Date(Date.now() - 10 * 60_000).toISOString())
        .limit(1);
      if (!tx?.length) return { ok: false };
      const { sendTransferEmails: send } = await import("@/lib/member-emails.server");
      const result = await send({
        senderId: context.userId,
        recipientId: data.recipientId,
        recipientName: data.recipientName,
        amount: data.amount,
        fee: data.fee,
      });
      return { ok: result.sent || result.received };
    } catch {
      return { ok: false };
    }
  });

// ---------------------------------------------------------------------------
// C11 — Vente confirmée (l'acheteur déclenche, deux emails partent)
// ---------------------------------------------------------------------------
const saleSchema = z.object({ orderId: z.string().uuid() });

export const sendSaleEmails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => saleSchema.parse(d))
  .handler(async ({ data, context }): Promise<EmailOutcome> => {
    try {
      // Anti-usurpation : l'appelant doit faire partie de la commande (RLS).
      const { data: own } = await context.supabase
        .from("orders")
        .select("id")
        .eq("id", data.orderId)
        .maybeSingle();
      if (!own) return { ok: false };
      const { sendSaleEmails: send } = await import("@/lib/member-emails.server");
      const result = await send({ orderId: data.orderId });
      return { ok: result.seller || result.buyer };
    } catch {
      return { ok: false };
    }
  });

// ---------------------------------------------------------------------------
// C14 — Boutique soumise (propriétaire) / statut (admin)
// ---------------------------------------------------------------------------
const shopSchema = z.object({
  shopId: z.string().uuid(),
  status: z.enum(["submitted", "approved", "refused"]),
  reason: z.string().max(600).optional(),
});

export const sendShopStatusEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => shopSchema.parse(d))
  .handler(async ({ data, context }): Promise<EmailOutcome> => {
    try {
      // Admin : décision → email au propriétaire. Propriétaire : accusé de
      // soumission. La vérification se fait côté serveur sur la table.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { sendShopStatusEmail: send } = await import("@/lib/member-emails.server");
      const { data: shop } = await supabaseAdmin
        .from("boutiques")
        .select("owner_id")
        .eq("id", data.shopId)
        .maybeSingle();
      const owner = (shop as { owner_id: string | null } | null)?.owner_id ?? null;
      if (!owner) return { ok: false };
      // L'appelant doit être le propriétaire (soumission) ou un admin (décision).
      const { data: roles } = await context.supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", context.userId);
      const isAdmin = (roles ?? []).some(
        (r: { role: string }) => r.role === "admin" || r.role === "super_admin",
      );
      if (context.userId !== owner && !isAdmin) return { ok: false };
      const sent = await send({
        shopId: data.shopId,
        status: data.status,
        refusalReason: data.reason,
      });
      return { ok: sent };
    } catch {
      return { ok: false };
    }
  });

// ---------------------------------------------------------------------------
// C15 — Vérification d'identité
// ---------------------------------------------------------------------------
const identitySchema = z.object({
  userId: z.string().uuid().optional(),
  status: z.enum(["received", "approved", "refused"]),
  reason: z.string().max(600).optional(),
});

export const sendIdentityEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => identitySchema.parse(d))
  .handler(async ({ data, context }): Promise<EmailOutcome> => {
    try {
      // « received » : le membre accuse réception pour lui-même.
      // « approved » / « refusé » : réservé aux administrateurs (email au membre).
      let target = context.userId;
      if (data.userId && data.userId !== context.userId) {
        const { data: roles } = await context.supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", context.userId);
        const isAdmin = (roles ?? []).some(
          (r: { role: string }) => r.role === "admin" || r.role === "super_admin",
        );
        if (!isAdmin) return { ok: false };
        target = data.userId;
      }
      const { sendIdentityEmail: send } = await import("@/lib/member-emails.server");
      const sent = await send({
        userId: target,
        status: data.status,
        refusalReason: data.reason,
      });
      return { ok: sent };
    } catch {
      return { ok: false };
    }
  });

// ---------------------------------------------------------------------------
// D16 — Nouveau message du chat interne (au destinataire)
// ---------------------------------------------------------------------------
const chatSchema = z.object({
  conversationId: z.string().uuid(),
  body: z.string().min(1).max(2000),
});

export const sendChatMessageEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => chatSchema.parse(d))
  .handler(async ({ data, context }): Promise<EmailOutcome> => {
    try {
      // Anti-usurpation : l'expéditeur doit appartenir à la conversation (RLS).
      const { data: conv } = await context.supabase
        .from("conversations")
        .select("id")
        .eq("id", data.conversationId)
        .maybeSingle();
      if (!conv) return { ok: false };
      const { sendChatMessageEmail: send } = await import("@/lib/member-emails.server");
      const sent = await send({
        conversationId: data.conversationId,
        senderId: context.userId,
        body: data.body,
      });
      return { ok: sent };
    } catch {
      return { ok: false };
    }
  });
