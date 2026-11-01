import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/webhooks/saspay")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        const { verifySaspaySignature, reconcileSaspayPayment, pickId } = await import("@/lib/saspay.server");
        const ok = await verifySaspaySignature(
          raw,
          request.headers.get("x-webhook-signature"),
          request.headers.get("x-webhook-timestamp"),
        );
        if (!ok) return new Response("Invalid signature", { status: 401 });

        let evt: any;
        try { evt = JSON.parse(raw); } catch { return new Response("Bad JSON", { status: 400 }); }
        const type = String(evt?.event ?? evt?.type ?? "");
        if (type === "webhook.test") return Response.json({ ok: true });

        const payload = evt?.data ?? evt?.payment ?? evt;
        const providerId = pickId(payload);
        const localHint = payload?.metadata?.ads_payment_id;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        let q = supabaseAdmin.from("saspay_payments" as any).select("id");
        q = providerId ? q.eq("provider_payment_id", providerId) : q.eq("id", localHint ?? "00000000-0000-0000-0000-000000000000");
        const { data: row } = await q.maybeSingle();
        if (!row) return Response.json({ ok: true, ignored: true });

        // Never trust webhook body alone: re-verify with SasPay before crediting.
        const res = await reconcileSaspayPayment((row as any).id);
        return Response.json({ ok: true, status: res.status });
      },
    },
  },
});
