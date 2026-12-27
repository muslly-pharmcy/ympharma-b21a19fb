import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'

// Paid AI illustration generation is held pending verified provider admission.
// The separately reviewed manual catalog media upload path is unchanged.
type ProductImageGenerationResult = {
  generated: number
  skipped: number
  results: { productId: string; ok: boolean; reason?: string; status?: 'approved' | 'pending' }[]
}

export const generateProductImages = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) =>
    z
      .object({
        productIds: z.array(z.string().uuid()).max(10).optional(),
        limit: z.number().int().min(1).max(10).default(3),
      })
      .parse(raw ?? {}),
  )
  .handler(async ({ context }): Promise<ProductImageGenerationResult> => {
    const { getActorFromSupabase, requirePermission } = await import('../session.server')
    const actor = await getActorFromSupabase(context.supabase, context.userId)
    requirePermission(actor, 'system.admin')
    requirePermission(actor, 'catalog.write')
    const uploadGrant = await context.supabase.rpc('has_org_permission', {
      _user_id: context.userId, _org_id: actor.organizationId, _permission: 'catalog.media.upload',
    })
    if (uploadGrant.error || uploadGrant.data !== true) throw new Error('لا تملك صلاحية رفع صور المنتجات')
    // Keep the existing permission contract, but deny before catalog reads,
    // gateway/provider calls, telemetry, or any generated image upload/write.
    throw new Error('توليد صور المنتجات بالذكاء الاصطناعي متوقف مؤقتًا إلى حين اعتماد ضوابط التكلفة والتنفيذ.')
  })
