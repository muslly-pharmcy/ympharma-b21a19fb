import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { resolveReviewedGuide } from './product-guide-policy'
import { REVIEWED_PRODUCT_GUIDES } from './reviewed-product-guides'

import { guideSafetyReview } from './product-guide-safety-review'

export type ProductAiGuide = NonNullable<ReturnType<typeof resolveReviewedGuide>>

async function readReviewedProductGuide(productId: string, organizationId?: string): Promise<ProductAiGuide | null> {
  if (guideSafetyReview(productId)) return null
  if (!REVIEWED_PRODUCT_GUIDES.some((record) => record.productId === productId)) return null
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
  let query = supabaseAdmin.from('catalog_products')
    .select('id, is_public, status, active_ingredients, strength, dosage_form, manufacturer, barcode')
    .eq('id', productId).eq('is_public', true).eq('status', 'approved')
  if (organizationId) query = query.eq('organization_id', organizationId)
  const { data, error } = await query.maybeSingle()
  if (error) throw new Error('تعذّر التحقق من دليل الصنف الآن.')
  if (!data) return null
  return resolveReviewedGuide(data, REVIEWED_PRODUCT_GUIDES)
}

export const getProductAiGuide = createServerFn({ method: 'POST' })
  .validator((raw: unknown) => z.object({ productId: z.string().uuid() }).parse(raw))
  .handler(({ data }) => readReviewedProductGuide(data.productId))

// Keep the staff entry point compatible without regenerating unsourced clinical guidance.
export const generateProductAiGuide = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => z.object({ productId: z.string().uuid() }).parse(raw))
  .handler(async ({ data, context }) => {
    const { getActorFromSupabase, requirePermission } = await import('../session.server')
    const actor = await getActorFromSupabase(context.supabase, context.userId)
    requirePermission(actor, 'catalog.write')
    const guide = await readReviewedProductGuide(data.productId, actor.organizationId)
    if (!guide) throw new Error('لا توجد نشرة مطابقة راجعها الصيدلي لهذا الصنف. لن تُولَّد جرعة أو تداخل غير موثق.')
    return guide
  })
