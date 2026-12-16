import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";

export default defineTool({
  name: "clinical_check",
  title: "Run a clinical safety check",
  description:
    "Run allergy, interaction, dose, contraindication, pregnancy, renal and hepatic checks for a list of drugs against an optional patient record. Advisory only — never a substitute for a licensed pharmacist.",
  inputSchema: {
    drugs: z
      .array(z.string().trim().min(1))
      .min(1)
      .describe("Drug names to evaluate together."),
    patient_id: z
      .string()
      .uuid()
      .nullable()
      .describe("Optional patient id whose allergies and conditions should be considered."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ drugs, patient_id }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text" as const, text: "Not authenticated" }], isError: true };
    }
    try {
      const { actorFromToken } = await import("../actor.server");
      const { loadClientRecord } = await import("@/lib/ai/runtime/ego-memory.server");
      const { groundClinically } = await import("@/lib/ai/runtime/clinical-rag.server");

      const actor = await actorFromToken(ctx);
      const { requirePermission } = await import("@/lib/session.server");
      requirePermission(actor, "ai.execute");
      if (patient_id) {
        requirePermission(actor, "patient.read");
        requirePermission(actor, "prescription.read");
      }
      const record = patient_id ? await loadClientRecord(actor.organizationId, patient_id) : null;
      const grounding = await groundClinically({ record, drugNames: drugs });

      if (!grounding.ran || grounding.confidence !== "verified" || !grounding.providerId) {
        return {
          content: [{ type: "text" as const, text: "Clinical evidence unavailable. Consult a licensed pharmacist; safety has not been established." }],
          isError: true,
        };
      }

      const text = grounding.warnings.length
        ? grounding.warnings
            .map((w) => `[${w.severity}/${w.category}] ${w.message} (${w.source})`)
            .join("\n")
        : "No warnings returned by the provider for the supplied data. This does not establish safety; confirm with a pharmacist.";

      return {
        content: [{ type: "text" as const, text }],
        structuredContent: {
          provider: grounding.providerId,
          confidence: grounding.confidence,
          highest_severity: grounding.highestSeverity,
          warnings: grounding.warnings,
        },
      };
    } catch (err) {
      return {
        content: [{ type: "text" as const, text: (err as Error).message }],
        isError: true,
      };
    }
  },
});
