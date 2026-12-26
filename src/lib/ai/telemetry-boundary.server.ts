// Global legacy telemetry is write-only for trusted server instrumentation.
// Its historical rows cannot establish tenant or branch ownership.
import type { Database } from '@/integrations/supabase/types'

type Row = Database['public']['Tables']['kernel_module_telemetry']['Insert']
export type TelemetryReceipt = { disposition: 'recorded' | 'unconfirmed' }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function allowLabel(value: unknown, choices: readonly string[]): string | null {
  return typeof value === 'string' && choices.includes(value) ? value : null
}
export function validCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null
}
export function validMetric(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER ? value : null
}
export async function persistTelemetry(row: Row): Promise<TelemetryReceipt> {
  try {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
    const result = await supabaseAdmin.from('kernel_module_telemetry').insert(row).select('id').single()
    if (!result.error && typeof result.data?.id === 'string' && UUID.test(result.data.id)) {
      return { disposition: 'recorded' }
    }
  } catch {
    // The result may be uncertain; never retry or log row/provider details.
  }
  console.warn('[telemetry] write unconfirmed')
  return { disposition: 'unconfirmed' }
}
