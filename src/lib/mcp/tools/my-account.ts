import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "get_my_account",
  title: "Mon compte ADS",
  description: "Get the signed-in member's profile, validation status, referral code and wallet balance.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_args, ctx) => {
    const sb = supabaseForUser(ctx);
    const uid = ctx.getUserId();
    const [{ data: p, error }, { data: w }] = await Promise.all([
      sb.from("profiles").select("full_name, phone, country, status, referral_code, member_number").eq("id", uid).maybeSingle(),
      sb.from("wallets").select("balance, pending_balance, total_earned, total_withdrawn, currency").eq("user_id", uid).maybeSingle(),
    ]);
    if (error) throw new ToolError(error.message);
    if (!p) throw new ToolError("Profil introuvable");
    const account = {
      full_name: p.full_name, phone: p.phone, country: p.country, status: String(p.status),
      referral_code: p.referral_code, member_number: p.member_number,
      wallet: w ? { balance: Number(w.balance), pending_balance: Number(w.pending_balance), total_earned: Number(w.total_earned), total_withdrawn: Number(w.total_withdrawn), currency: w.currency } : null,
    };
    return { content: [{ type: "text", text: JSON.stringify(account) }], structuredContent: { account } };
  },
});
