import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/integrations/supabase/types'

type PublicSchema = Database['public']
type AppRole = PublicSchema['Enums']['app_role']
type CurrentContract = {
  public: Omit<PublicSchema, 'Functions'> & {
    Functions: Omit<PublicSchema['Functions'], 'has_role'> & {
      has_role: { Args: { user_id: string; required_role: AppRole }; Returns: boolean }
    }
  }
}

export async function checkAppRole(
  caller: SupabaseClient<Database>,
  verifiedUserId: string,
  role: AppRole,
): Promise<boolean> {
  const current = caller as unknown as SupabaseClient<CurrentContract>
  let result = await current.rpc('has_role', { user_id: verifiedUserId, required_role: role })
  // Preserve the older linked project's contract only when the current signature is absent.
  if (result.error?.code === 'PGRST202') {
    result = await caller.rpc('has_role', { _user_id: verifiedUserId, _role: role })
  }
  if (result.error || typeof result.data !== 'boolean') {
    throw new Error('تعذّر التحقق من الصلاحيات الآن')
  }
  return result.data
}
