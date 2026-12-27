import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/integrations/supabase/types'
import { checkAppRole } from '@/lib/app-role-check.server'

export type LegacyCrmActor = { supabase: SupabaseClient<Database>; userId: string }

export async function requireLegacyCrmAdministrator(context: LegacyCrmActor): Promise<void> {
  if (!context.userId) throw new Error('صلاحيات المدير مطلوبة')
  if (await checkAppRole(context.supabase, context.userId, 'admin')) return
  if (await checkAppRole(context.supabase, context.userId, 'owner')) return
  throw new Error('صلاحيات المدير مطلوبة')
}

// No organization/branch ownership exists on legacy log or configuration.
// Do not read historical rows or disclose destinations to global app roles.
const HELD = { disposition: 'held_unverified_scope' as const } 
export async function getLegacyCrmLogStatus(context: LegacyCrmActor) {
  await requireLegacyCrmAdministrator(context)
  return HELD
}
export async function getLegacyCrmSettingsStatus(context: LegacyCrmActor) {
  await requireLegacyCrmAdministrator(context)
  return HELD
}
export async function rejectLegacyCrmSettingsUpdate(context: LegacyCrmActor): Promise<never> {
  await requireLegacyCrmAdministrator(context)
  throw new Error('إعدادات المزامنة معلّقة حتى اعتماد نطاق المنشأة ووجهة الاستلام.')
}
