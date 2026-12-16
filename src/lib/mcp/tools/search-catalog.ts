import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { ToolContext } from "@lovable.dev/mcp-js";
import { getPublicSupabaseConfig } from "@/integrations/supabase/public-config";
import { ilikeContains, sanitizeFilterTerm } from "@/lib/security/postgrest-filter";
import { publicCatalogSearchTerms } from "@/lib/public-catalog-search";
import { attachCurrentNameCandidates, findReferenceAliases } from "@/lib/ai/catalog-reference-discovery";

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
    "Search the public approved Muslly catalog using Arabic or English names, barcode, or recorded generic name. Registry name candidates are strictly discovery-only and never establish ingredients, indications, interactions, dispensing status, or equivalence of the local pack.",
  inputSchema: {
    query: z.string().min(1).max(200).describe("Search term: product name, barcode, or recorded generic name."),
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
    const terms = [...new Set([term, ...publicCatalogSearchTerms(query).map((variant) => sanitizeFilterTerm(variant)).filter(Boolean)])].slice(0, 6);
    const supabase = supabaseForUser(ctx);
    const max = limit ?? 20;
    const { data, error } = await supabase
      .from("catalog_products")
      .select("id, name_ar, name_en, barcode, generic_name, active_ingredients, requires_prescription")
      .eq("status", "approved")
      .eq("is_public", true)
      .or(terms.flatMap((variant) => ["name_ar", "name_en", "barcode", "generic_name"].map((column) => ilikeContains(column, variant))).join(","))
      .limit(max);
    if (error) {
      return { content: [{ type: "text", text: error.message }], isError: true };
    }
    const aliases = findReferenceAliases(query).slice(0, max);
    const results = data ?? [];
    const alreadyVisible = new Set(results.map((product) => product.id));
    const otherIds = aliases.map((alias) => alias.productId).filter((id) => !alreadyVisible.has(id));
    const lookup = otherIds.length
      ? await supabase.from("catalog_products").select("id, name_ar, name_en")
          .eq("status", "approved").eq("is_public", true).in("id", otherIds).limit(otherIds.length)
      : null;
    const visibleNames = [...results, ...(lookup?.error ? [] : lookup?.data ?? [])];
    const nameCandidates = attachCurrentNameCandidates(aliases, visibleNames);
    const payload = {
      results,
      nameCandidates,
      referenceLookup: lookup?.error ? "unavailable" : "discovery_only",
      clinicalGuidance: "الاسم التجاري والمرشح المرجعي للبحث فقط. لا تعتمد المادة أو الاستخدام أو التداخل إلا من دليل الصنف المطابق المراجع، وإلا اطلب تحقق الصيدلي.",
    };
    return {
      content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
      structuredContent: payload,
    };
  },
});
