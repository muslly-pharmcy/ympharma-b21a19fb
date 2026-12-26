import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/integrations/supabase/types'
import { checkAppRole } from '../app-role-check.server'
import { diagnosticPhase, type DiagnosticPhaseId, type DiagnosticReport, type DiagnosticStatus } from './diagnostic-status'
type Context = {supabase: SupabaseClient<Database>; userId: string}

/** The old screens were admin-only, not a platform superuser capability.
 * Preserve that access without bypassing RLS or granting roles.
 */
async function assertDiagnosticAdmin(context: Context) {
  if (!context.userId || !(await checkAppRole(context.supabase,context.userId,'admin'))) {
    throw new Error('صلاحيات المشرف مطلوبة')
  }
}
/** No live probes: these are staged diagnostics until isolated evidence exists. */
export async function readDiagnosticPhase(context: Context,id: DiagnosticPhaseId): Promise<DiagnosticStatus> {
  await assertDiagnosticAdmin(context)
  return diagnosticPhase(id)
}
export async function readDiagnosticReport(context: Context,ids: readonly DiagnosticPhaseId[]): Promise<DiagnosticReport> {
  await assertDiagnosticAdmin(context)
  return {scope:'administrator_authorization_only',phases:ids.map(diagnosticPhase)}
}
