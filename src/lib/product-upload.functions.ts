import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const attachDigitalFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ productId: z.string().uuid(), path: z.string().min(1).max(400) }).parse(data))
  .handler(async ({ data, context }) => {
    if (!data.path.startsWith(`${context.userId}/`) || data.path.includes("..")) throw new Error("Fichier non autorisé");
    const { data: product, error } = await context.supabase.from("products").select("id,seller_id,product_type").eq("id", data.productId).eq("seller_id", context.userId).maybeSingle();
    if (error || !product || product.product_type !== "digital") throw new Error("Produit numérique introuvable");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const folder = data.path.slice(0, data.path.lastIndexOf("/"));
    const name = data.path.slice(data.path.lastIndexOf("/") + 1);
    const { data: files, error: fileError } = await supabaseAdmin.storage.from("product-files").list(folder, { search: name });
    if (fileError || !files?.some((file) => file.name === name)) throw new Error("Importez le fichier avant de publier");
    const { error: updateError } = await supabaseAdmin.from("products").update({ file_url: `product-files/${data.path}` }).eq("id", product.id).eq("seller_id", context.userId);
    if (updateError) throw new Error("Impossible d’associer le fichier au produit");
    return { ok: true };
  });