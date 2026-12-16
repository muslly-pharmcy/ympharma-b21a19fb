// Server-only: saving the public store's section order. Global sections have
// no caller write policy, so the role is checked here before the privileged write.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/integrations/supabase/types'
import { getActorFromSupabase } from './session.server'
import { canManageShopSections, normalizeSectionOrder } from './shop-sections'

export async function saveShopSectionOrder(
  context: { supabase: SupabaseClient<Database>; userId: string },
  slugs: readonly string[],
) {
  const order = normalizeSectionOrder(slugs)
  const actor = await getActorFromSupabase(context.supabase, context.userId)
  if (!canManageShopSections(actor)) throw new Error('ترتيب أقسام المتجر متاح لمشرف المنصة فقط')
  const { isSupabaseAdminConfigured, supabaseAdmin } = await import('@/integrations/supabase/client.server')
  if (!isSupabaseAdminConfigured()) throw new Error('تعذر حفظ الترتيب الآن؛ حاول لاحقاً')
  let saved = 0
  for (const [index, slug] of order.entries()) {
    const { data, error } = await supabaseAdmin
      .from('catalog_categories')
      .update({ sort_order: index + 1 })
      .is('organization_id', null)
      .eq('slug', slug)
      .select('id')
    if (error) throw new Error('تعذر حفظ ترتيب الأقسام')
    saved += data?.length ?? 0
  }
  return { ok: true as const, saved }
}
