// Sun Core planetary telemetry — health, latency, error rate and budget per module.
// Written by module wrappers; the unscoped reader is held.
import { allowLabel, persistTelemetry, validCount, validMetric, type TelemetryReceipt } from '../telemetry-boundary.server'

export const MODULE_KEYS = [
  'inventory',
  'clinical',
  'ocr',
  'social',
  'crm',
  'analytics',
  'tools',
  'kernel',
] as const

export type ModuleKey = (typeof MODULE_KEYS)[number]

export interface TelemetrySample {
  moduleKey: ModuleKey
  latencyMs?: number
  ok: boolean
  budgetUsed?: number
  meta?: Record<string, unknown>
}

/** Record only controlled, non-identifying metadata. Never retries. */
export async function recordModuleRun(sample: TelemetrySample): Promise<TelemetryReceipt> {
  const moduleKey = allowLabel(sample.moduleKey, MODULE_KEYS)
  if (!moduleKey) return { disposition: 'unconfirmed' }
  const budget = validMetric(sample.budgetUsed)
  return persistTelemetry({
    module_key: moduleKey,
    status: sample.ok ? 'healthy' : 'degraded',
    latency_ms: validCount(sample.latencyMs),
    error_rate: sample.ok ? 0 : 1,
    budget_used: budget ?? 0,
    runs: 1,
    failures: sample.ok ? 0 : 1,
    meta: {
      kind: 'module_run',
      surface: allowLabel(sample.meta?.surface, ['chat-widget']),
      failure: !sample.ok,
      usage_known: budget !== null,
    },
  })
}

/**
 * Wrap any module call with telemetry + a self-healing fallback.
 * On failure the fallback value is returned instead of throwing.
 */
export async function withModuleTelemetry<T>(
  moduleKey: ModuleKey,
  fn: () => Promise<T>,
  fallback?: () => T,
): Promise<T> {
  const started = Date.now()
  try {
    const result = await fn()
    void recordModuleRun({ moduleKey, ok: true, latencyMs: Date.now() - started })
    return result
  } catch (e) {
    void recordModuleRun({
      moduleKey,
      ok: false,
      latencyMs: Date.now() - started,
    })
    if (fallback) return fallback()
    throw e
  }
}

/** No global read or false zero-valued status while ownership is unknown. */
export async function planetaryStatus(_hours = 24): Promise<{ disposition: 'held_unverified_scope'; modules: null }> {
  return { disposition: 'held_unverified_scope', modules: null }
}
