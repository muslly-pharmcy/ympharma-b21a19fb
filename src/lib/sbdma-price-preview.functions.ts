import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { asImportClient } from './import-client-types'

export const previewSbdmaPriceReview = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => z.object({ jobId: z.string().uuid() }).strict().parse(raw))
  .handler(async ({ data, context }) => {
    const { resolveImportScope } = await import('./import-scope.server')
    const scope = await resolveImportScope(context, 'catalog.verify')
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
    const { parsePriceReviewPreview } = await import('./sbdma-price-preview')
    const { data: result, error } = await asImportClient(supabaseAdmin).rpc('preview_sbdma_price_review_candidate', {
      p_reviewer: scope.userId, p_org: scope.organizationId, p_job: data.jobId,
    })
    if (error) throw new Error('المراجعة غير متاحة: تحقق من الصلاحية واكتمال الدفعة وترحيل قاعدة البيانات')
    return parsePriceReviewPreview(result, data.jobId)
  })
