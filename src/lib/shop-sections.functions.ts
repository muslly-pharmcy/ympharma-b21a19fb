import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'

export const saveShopSections = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => z.object({ slugs: z.array(z.string().min(1).max(60)).min(1).max(20) }).parse(raw))
  .handler(async ({ data, context }) => {
    const { saveShopSectionOrder } = await import('./shop-sections.server')
    return saveShopSectionOrder(context, data.slugs)
  })
