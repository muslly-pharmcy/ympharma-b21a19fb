import { checkAppRole } from '../app-role-check.server'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/integrations/supabase/types'
import { aiHealthSummary } from './observability.server'

export async function getAiHealthForActor(context: {supabase: SupabaseClient<Database>; userId: string}, hours: number) {
  const isAdmin = await checkAppRole(context.supabase, context.userId, 'admin')
  const isOwner = !isAdmin && await checkAppRole(context.supabase, context.userId, 'owner')
  if (!isAdmin && !isOwner) throw new Error('صلاحيات المشرف مطلوبة')
  return aiHealthSummary(hours)
}
