import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { ToolContext } from "@lovable.dev/mcp-js";
import { getPublicSupabaseConfig } from "@/integrations/supabase/public-config";
import { ilikeContains, sanitizeFilterTerm } from "@/lib/security/postgrest-filter";

function supabaseForUser(ctx: ToolContext) {
  const { url, publishableKey } = getPublicSupabaseConfig();
  if (!url || !publishableKey) throw new Error("Supabase public configuration is missing");
  return createClient(url, publishableKey, {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export default defineTool({
  name: "search_catalog",
  title: "Search product catalog",
  description:
    "Search the Muslly pharmacy product catalog by product name, barcode, or recorded generic name. Returns approved public products visible to the signed-in user; missing ingredient details remain unknown.",
  inputSchema: {
    query: z.string().min(1).describe("Search term: product name, barcode, or recorded generic name."),
    limit: z.number().int().min(1).max(50).optional().describe("Maximum results to return (default 20)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ query, limit }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const term = sanitizeFilterTerm(query);
    if (!term) {
      return { content: [{ type: "text", text: "Invalid search query" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    const max = limit ?? 20;
    const { data, error } = await supabase
      .from("catalog_products")
      .select("id, name_ar, name_en, barcode, generic_name, active_ingredients, requires_prescription")
      .eq("status", "approved")
      .eq("is_public", true)
      .or(["name_ar", "name_en", "barcode", "generic_name"].map((column) => ilikeContains(column, term)).join(","))
      .limit(max);
    if (error) {
      return { content: [{ type: "text", text: error.message }], isError: true };
    }
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { results: data ?? [] },
    };
  },
});
