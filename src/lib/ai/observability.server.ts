// Unified AI observability — one write path for every AI call in the app.
//
// Phase 1 (Stabilize): each provider call site records a single row so the
// A scoped, verified Control Tower reader is not yet available. Reuses the existing `kernel_module_telemetry`
// table (module_key = 'kernel', meta.kind = 'ai_call') — no duplicate infra.

import type { AiErrorClass } from './error-classify'
import { allowLabel, persistTelemetry, validCount, type TelemetryReceipt } from './telemetry-boundary.server'

export interface AiCallRecord {
  /** Product surface making the call, e.g. 'patient-chat', 'vision-rx', 'social'. */
  feature: string
  model: string
  /** 'openai' | 'gateway' | any provider label the call site uses. */
  backend?: string
  ok: boolean
  latencyMs?: number
  errorClass?: AiErrorClass
  tokensIn?: number
  tokensOut?: number
  toolCalls?: number
  correlationId?: string
}

const FEATURES = ['patient-chat', 'cosmic-search', 'product-guide', 'product-imagery',
  'product-image-search', 'social-posts', 'social-posts-cron', 'vision', 'vision-rx',
  'vision-invoice', 'unlabelled'] as const
const MODELS = ['gpt-5.6-luna','gpt-5.6-terra','gpt-5.6-sol','google-cse',
  'google/gemini-3-flash-preview','google/gemini-3.1-flash-image','google/gemini-3.1-flash-lite',
  'google/gemini-3.5-flash','google/gemini-2.5-pro','google/gemini-3.1-pro-preview',
  'openai/gpt-5.4-nano','openai/gpt-5.4-mini','openai/gpt-5.5'] as const
const BACKENDS = ['openai','gateway','google'] as const
const ERROR_CLASSES = ['missing_key','unauthorized','forbidden','rate_limited','invalid_request',
  'upstream','network','aborted','no_credit','malformed'] as const

/** Never throws; no raw identifiers, product/patient payloads, or provider text. */
export async function recordAiCall(record: AiCallRecord): Promise<TelemetryReceipt> {
  const input = validCount(record.tokensIn)
  const output = validCount(record.tokensOut)
  const total = input !== null && output !== null ? validCount(input + output) : null
  return persistTelemetry({
    module_key: 'kernel',
    status: record.ok ? 'healthy' : 'degraded',
    latency_ms: validCount(record.latencyMs),
    error_rate: record.ok ? 0 : 1,
    // The legacy column is NOT NULL. Zero placeholder is explicitly unmeasured.
    budget_used: total ?? 0,
    runs: 1,
    failures: record.ok ? 0 : 1,
    meta: {
      kind: 'ai_call',
      feature: allowLabel(record.feature, FEATURES) ?? 'unknown',
      model: allowLabel(record.model, MODELS) ?? 'unknown',
      backend: allowLabel(record.backend, BACKENDS),
      error_class: allowLabel(record.errorClass, ERROR_CLASSES),
      usage_known: total !== null,
      tokens_in: input,
      tokens_out: output,
      tool_calls: validCount(record.toolCalls),
    },
  })
}

/** Wrap any AI call so success, latency and error class are always recorded. */
export async function withAiTelemetry<T>(
  meta: { feature: string; model: string; backend?: string; correlationId?: string },
  fn: () => Promise<T>,
): Promise<T> {
  const started = Date.now()
  try {
    const out = await fn()
    void recordAiCall({ ...meta, ok: true, latencyMs: Date.now() - started })
    return out
  } catch (err) {
    const { classifyThrownAi } = await import('./error-classify')
    void recordAiCall({
      ...meta,
      ok: false,
      latencyMs: Date.now() - started,
      errorClass: classifyThrownAi(err),
    })
    throw err
  }
}

export interface AiHealthSummary {
  disposition: 'held_unverified_scope'
  windowHours: number
  totals: null
}

/** No global read, provider configuration disclosure or fabricated metrics. */
export async function aiHealthSummary(hours = 24): Promise<AiHealthSummary> {
  return { disposition: 'held_unverified_scope', windowHours: hours, totals: null }
}
