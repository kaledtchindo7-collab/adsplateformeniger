import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "list_my_notifications",
  title: "Mes notifications",
  description: "List the signed-in member's most recent ADS notifications.",
  inputSchema: { limit: z.number().int().min(1).max(50).default(10).describe("How many notifications to return.") },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ limit }, ctx) => {
    const sb = supabaseForUser(ctx);
    const { data, error } = await sb.from("notifications")
      .select("title, body, type, read, created_at")
      .eq("user_id", ctx.getUserId()).order("created_at", { ascending: false }).limit(limit);
    if (error) throw new ToolError(error.message);
    const notifications = (data ?? []).map((n) => ({ title: n.title, body: n.body, type: n.type, read: n.read, created_at: n.created_at }));
    return { content: [{ type: "text", text: JSON.stringify(notifications) }], structuredContent: { notifications } };
  },
});
