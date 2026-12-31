import {
  accountActivatedEmail,
  buyerOrderEmail,
  depositReceiptEmail,
  identityVerificationEmail,
  newChatMessageEmail,
  sellerSaleEmail,
  sendServerEmail,
  shopStatusEmail,
  transferReceivedEmail,
  transferSentEmail,
  withdrawalEmail,
  type EmailTemplate,
} from "@/lib/email-templates.server";

/**
 * Emails transactionnels aux membres — envoi « meilleure effort ».
 *
 * Règles :
 *  - aucun appel ne lève d'erreur vers l'appelant (retour booléen) ;
 *  - l'adresse email est lue côté serveur uniquement (service role) ;
 *  - si RESEND_API_KEY est absent, l'envoi est ignoré silencieusement
 *    (déjà couvert par sendServerEmail).
 */

export interface MemberIdentity {
  userId: string;
  email: string | null;
  name: string | null;
}

/** Charge l'email et le nom public d'un membre (service role, jamais exposé au client). */
export async function loadMemberIdentity(userId: string): Promise<MemberIdentity> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let email: string | null = null;
  let name: string | null = null;
  try {
    const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
    email = data?.user?.email ?? null;
  } catch {
    /* meilleure effort */
  }
  try {
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("full_name")
      .eq("id", userId)
      .maybeSingle();
    name = (profile as { full_name?: string | null } | null)?.full_name ?? null;
  } catch {
    /* meilleure effort */
  }
  return { userId, email, name };
}

/** Envoie un gabarit à un membre ; faux si l'email est inconnu ou l'envoi échoue. */
export async function sendMemberEmail(userId: string, template: EmailTemplate): Promise<boolean> {
  const identity = await loadMemberIdentity(userId);
  if (!identity.email) return false;
  return sendServerEmail({
    to: identity.email,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
}

// ---------------------------------------------------------------------------
// B7 — Dépôt
// ---------------------------------------------------------------------------
export async function sendDepositEmail(opts: {
  userId: string;
  amount: number;
  status: "confirmed" | "pending";
  reference?: string | null;
  method?: string | null;
  newBalance?: number | null;
}): Promise<boolean> {
  const identity = await loadMemberIdentity(opts.userId);
  if (!identity.email) return false;
  return sendServerEmail({
    to: identity.email,
    ...asPayload(
      depositReceiptEmail({
        name: identity.name ?? undefined,
        amount: opts.amount,
        status: opts.status,
        reference: opts.reference ?? undefined,
        method: opts.method ?? undefined,
        newBalance: opts.newBalance ?? undefined,
      }),
    ),
  });
}

// ---------------------------------------------------------------------------
// B8 — Retrait
// ---------------------------------------------------------------------------
export async function sendWithdrawalEmail(opts: {
  userId: string;
  amount: number;
  status: "pending" | "validated" | "refused";
  fees?: number;
  net?: number;
  beneficiary?: string;
  operator?: string;
  reference?: string;
  refusalReason?: string;
}): Promise<boolean> {
  const identity = await loadMemberIdentity(opts.userId);
  if (!identity.email) return false;
  return sendServerEmail({
    to: identity.email,
    ...asPayload(
      withdrawalEmail({
        name: identity.name ?? undefined,
        amount: opts.amount,
        status: opts.status,
        fees: opts.fees,
        net: opts.net,
        beneficiary: opts.beneficiary,
        operator: opts.operator,
        reference: opts.reference,
        refusalReason: opts.refusalReason,
      }),
    ),
  });
}

// ---------------------------------------------------------------------------
// B9 — Transfert entre membres (deux courriels)
// ---------------------------------------------------------------------------
export async function sendTransferEmails(opts: {
  senderId: string;
  recipientId: string;
  recipientName: string;
  amount: number;
  fee: number;
}): Promise<{ sent: boolean; received: boolean }> {
  const [sender, recipient] = await Promise.all([
    loadMemberIdentity(opts.senderId),
    loadMemberIdentity(opts.recipientId),
  ]);
  const totalDebited = opts.amount; // le brut est débité, les frais sont inclus
  const [sent, received] = await Promise.all([
    sender.email
      ? sendServerEmail({
          to: sender.email,
          ...asPayload(
            transferSentEmail({
              name: sender.name ?? undefined,
              amount: opts.amount - opts.fee,
              fees: opts.fee,
              totalDebited,
              recipient: opts.recipientName,
            }),
          ),
        })
      : Promise.resolve(false),
    recipient.email
      ? sendServerEmail({
          to: recipient.email,
          ...asPayload(
            transferReceivedEmail({
              name: recipient.name ?? undefined,
              amount: opts.amount - opts.fee,
              sender: sender.name ?? "Un membre ADS",
            }),
          ),
        })
      : Promise.resolve(false),
  ]);
  return { sent, received };
}

// ---------------------------------------------------------------------------
// B10 — Activation de compte (paiement 2 000 FCFA confirmé)
// ---------------------------------------------------------------------------
export async function sendActivationEmail(opts: {
  userId: string;
  amount: number;
  reference?: string | null;
}): Promise<boolean> {
  const identity = await loadMemberIdentity(opts.userId);
  if (!identity.email) return false;
  return sendServerEmail({
    to: identity.email,
    ...asPayload(
      accountActivatedEmail({
        name: identity.name ?? undefined,
        amount: opts.amount,
        reference: opts.reference ?? undefined,
      }),
    ),
  });
}

// ---------------------------------------------------------------------------
// C11 — Vente d'un produit : vendeur + acheteur
// ---------------------------------------------------------------------------
export async function sendSaleEmails(opts: {
  orderId: string;
}): Promise<{ seller: boolean; buyer: boolean }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: order } = await supabaseAdmin
    .from("orders")
    .select(
      "id,buyer_id,seller_id,amount,seller_share,status,created_at,product_id,products(title,product_type)",
    )
    .eq("id", opts.orderId)
    .maybeSingle();
  const o = order as {
    buyer_id: string;
    seller_id: string;
    amount: number;
    seller_share: number;
    status: string;
    product_id: string;
    products: { title: string | null; product_type?: string | null } | null;
  } | null;
  if (!o) return { seller: false, buyer: false };

  const [seller, buyer] = await Promise.all([
    loadMemberIdentity(o.seller_id),
    loadMemberIdentity(o.buyer_id),
  ]);
  const title = o.products?.title ?? "Produit ADS";
  const isDigital = o.products?.product_type !== "physical";
  const [sellerSent, buyerSent] = await Promise.all([
    seller.email
      ? sendServerEmail({
          to: seller.email,
          ...asPayload(
            sellerSaleEmail({
              sellerName: seller.name ?? undefined,
              buyerName: buyer.name ?? "Un membre ADS",
              items: [{ title, quantity: 1, unitPrice: Number(o.amount) }],
              delivery: isDigital ? "digital" : "niamey",
              netSeller: Number(o.seller_share),
            }),
          ),
        })
      : Promise.resolve(false),
    buyer.email
      ? sendServerEmail({
          to: buyer.email,
          ...asPayload(
            buyerOrderEmail({
              buyerName: buyer.name ?? undefined,
              orders: [
                {
                  sellerName: seller.name ?? "Vendeur ADS",
                  items: [{ title, quantity: 1, unitPrice: Number(o.amount) }],
                },
              ],
              total: Number(o.amount),
              deliveryMode: isDigital ? "digital" : "niamey",
            }),
          ),
        })
      : Promise.resolve(false),
  ]);
  return { seller: sellerSent, buyer: buyerSent };
}

// ---------------------------------------------------------------------------
// C14 — Boutique soumise / approuvée / refusée
// ---------------------------------------------------------------------------
export async function sendShopStatusEmail(opts: {
  shopId: string;
  status: "submitted" | "approved" | "refused";
  refusalReason?: string;
}): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: shop } = await supabaseAdmin
    .from("boutiques")
    .select("name,owner_id")
    .eq("id", opts.shopId)
    .maybeSingle();
  const s = shop as { name: string; owner_id: string | null } | null;
  if (!s?.owner_id) return false;
  return sendMemberEmail(
    s.owner_id,
    shopStatusEmail({
      shopName: s.name,
      status: opts.status,
      refusalReason: opts.refusalReason,
    }),
  );
}

// ---------------------------------------------------------------------------
// C15 — Vérification d'identité
// ---------------------------------------------------------------------------
export async function sendIdentityEmail(opts: {
  userId: string;
  status: "received" | "approved" | "refused";
  refusalReason?: string;
}): Promise<boolean> {
  const identity = await loadMemberIdentity(opts.userId);
  if (!identity.email) return false;
  return sendServerEmail({
    to: identity.email,
    ...asPayload(
      identityVerificationEmail({
        name: identity.name ?? undefined,
        status: opts.status,
        refusalReason: opts.refusalReason,
      }),
    ),
  });
}

// ---------------------------------------------------------------------------
// D16 — Nouveau message dans le chat interne
// ---------------------------------------------------------------------------
export async function sendChatMessageEmail(opts: {
  conversationId: string;
  senderId: string;
  body: string;
}): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: conv } = await supabaseAdmin
    .from("conversations")
    .select("user_a_id,user_b_id")
    .eq("id", opts.conversationId)
    .maybeSingle();
  const c = conv as { user_a_id: string; user_b_id: string } | null;
  if (!c) return false;
  const recipientId = opts.senderId === c.user_a_id ? c.user_b_id : c.user_a_id;
  const [sender, recipient] = await Promise.all([
    loadMemberIdentity(opts.senderId),
    loadMemberIdentity(recipientId),
  ]);
  if (!recipient.email) return false;
  return sendServerEmail({
    to: recipient.email,
    ...asPayload(
      newChatMessageEmail({
        recipientName: recipient.name ?? undefined,
        senderName: sender.name ?? "Un membre ADS",
        preview: opts.body,
        ctaUrl: `/messages/${opts.conversationId}`,
      }),
    ),
  });
}

function asPayload(template: EmailTemplate): { subject: string; html: string; text: string } {
  return { subject: template.subject, html: template.html, text: template.text };
}
