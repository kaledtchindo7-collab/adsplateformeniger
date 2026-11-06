import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Returns a paid product's file link only to its buyer, seller or an admin.
export const getProductDownload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ productId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin.from("products").select("seller_id,file_url").eq("id", data.productId).maybeSingle();
    if (!p) return { ok: false as const, error: "Produit introuvable" };
    let allowed = p.seller_id === userId;
    if (!allowed) {
      const { data: isAdmin } = await supabase.rpc("is_admin", { _user_id: userId });
      allowed = !!isAdmin;
    }
    if (!allowed) {
      const { data: o } = await supabaseAdmin.from("orders").select("id").eq("buyer_id", userId)
        .eq("product_id", data.productId).in("status", ["paid", "delivered"]).limit(1);
      allowed = !!o?.length;
    }
    if (!allowed) return { ok: false as const, error: "Achetez ce produit pour le télécharger" };
    if (!p.file_url) return { ok: false as const, error: "Fichier bientôt disponible. Contactez le vendeur." };
    if (p.file_url.startsWith("product-files/")) {
      const path = p.file_url.slice("product-files/".length);
      const { data: signed, error } = await supabaseAdmin.storage.from("product-files").createSignedUrl(path, 120, { download: true });
      if (error || !signed) return { ok: false as const, error: "Téléchargement indisponible, réessayez" };
      return { ok: true as const, url: signed.signedUrl };
    }
    return { ok: true as const, url: p.file_url };
  });
