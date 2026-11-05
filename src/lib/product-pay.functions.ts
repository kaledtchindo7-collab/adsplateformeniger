import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const delivery = z.object({ city: z.string().trim().min(2).max(60), address: z.string().trim().min(3).max(200), phone: z.string().trim().min(8).max(20), notes: z.string().trim().max(300).optional() }).nullable().optional();
const phone = z.string().regex(/^\d{8}$/, "Numéro Airtel Niger à 8 chiffres");

// Visitor without account: pays the product by Mobile Money.
export const startGuestProductPayment = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ productId: z.string().uuid(), phone, name: z.string().trim().min(2).max(80), delivery }).parse(d))
  .handler(async ({ data }) => {
    const { startProductSaspay } = await import("./saspay.server");
    return startProductSaspay({ productId: data.productId, phone: data.phone, name: data.name, delivery: data.delivery ?? null });
  });

// Signed-in member paying by Mobile Money (order is attached to the account).
export const startMemberProductPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ productId: z.string().uuid(), phone, delivery }).parse(d))
  .handler(async ({ data, context }) => {
    const { startProductSaspay } = await import("./saspay.server");
    const c = context.claims as { email?: string; user_metadata?: { full_name?: string } };
    return startProductSaspay({ productId: data.productId, phone: data.phone, buyerId: context.userId, email: c?.email, name: c?.user_metadata?.full_name, delivery: data.delivery ?? null });
  });

// Status check by the holder of the payment's secret token; returns the file link once paid.
export const checkProductPayment = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: z.string().uuid(), token: z.string().min(20).max(100) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin.from("product_payments").select("id,access_token,product_id").eq("id", data.id).maybeSingle();
    if (!p || p.access_token !== data.token) return { status: "NOT_FOUND" as string, url: null as string | null };
    const { reconcileProductPayment } = await import("./saspay.server");
    const r = await reconcileProductPayment(p.id);
    if (r.status !== "SUCCESS") return { status: r.status as string, url: null as string | null };
    const { data: prod } = await supabaseAdmin.from("products").select("file_url").eq("id", p.product_id).maybeSingle();
    return { status: "SUCCESS", url: (prod?.file_url ?? null) as string | null };
  });
