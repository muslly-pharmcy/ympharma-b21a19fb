// Shared external image-analysis boundary. A valid credential, input image,
// model preference or schema is not provider-specific admission. No input
// inspection, gateway, telemetry, raw extraction or fallback is permitted
// until a reviewed server-only v3 reservation and privacy contract is bound.
import type { z } from 'zod'
import { ProviderAdmissionRequired } from './runtime/provider-admission-hold'

export interface VisionCallInput<TSchema extends z.ZodTypeAny> {
  systemPrompt: string
  userPrompt: string
  imageUrl: string // https:// URL (signed URL) or data:image/...;base64,...
  schema: TSchema
  // 'flash' is fine for most receipts/prescriptions; caller may bump if needed.
  model?: string
  maxOutputTokens?: number
  /** Observability label, e.g. 'vision-rx' or 'vision-invoice'. */
  feature?: string
}

export interface VisionCallResult<T> {
  data: T | null
  rawText: string
  usedFallback: boolean
  model: string
}

export async function callVision<TSchema extends z.ZodTypeAny>(
  _input: VisionCallInput<TSchema>,
): Promise<VisionCallResult<z.infer<TSchema>>> {
  throw new ProviderAdmissionRequired()
}
