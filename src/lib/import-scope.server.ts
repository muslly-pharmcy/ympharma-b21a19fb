import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/integrations/supabase/types'
import { assertSingleOcrOrganization } from './ocr-tenant-matching'
import { getActorFromSupabase } from './session.server'

type Caller = { supabase: SupabaseClient<Database>; userId: string }
export async function resolveImportScope(context: Caller, permission: 'ocr.purchase.draft' | 'catalog.write' | 'catalog.verify') {
  const actor = await getActorFromSupabase(context.supabase, context.userId)
  const { data: memberships, error } = await context.supabase.from('organization_members')
    .select('organization_id, role').eq('user_id', context.userId).eq('status', 'active').limit(2)
  if (error) throw new Error('تعذر التحقق من عضوية المؤسسة')
  const organizationId = assertSingleOcrOrganization(memberships, actor.organizationId)
  if (!memberships || !['owner', 'admin'].includes(memberships[0]!.role)) throw new Error('صلاحية مدير المؤسسة مطلوبة')
  const { data: allowed, error: permissionError } = await context.supabase.rpc('has_org_permission', {
    _user_id: context.userId, _org_id: organizationId, _permission: permission,
  })
  if (permissionError || allowed !== true) throw new Error('صلاحية الاستيراد الآمن غير متاحة')
  return { organizationId, userId: context.userId }
}
