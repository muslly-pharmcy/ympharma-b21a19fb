import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { proposeCatalogCategory } from './catalog-classification-review'

const PAGE_SIZE = 50

export const listUncategorizedCatalogReview = createServerFn({ method: 'GET' })
  .validator((raw: unknown) => z.object({ after: z.string().uuid().nullable() }).parse(raw))
  .handler(async ({ data }) => {
    const { getActor, requirePermission } = await import('./session.server')
    const actor = await getActor()
    requirePermission(actor, 'catalog.write')
    if (!actor.organizationId) throw new Error('لم تُحدد منشأة نشطة.')
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
    let query = supabaseAdmin.from('catalog_products')
      .select('id,name_ar,name_en,requires_prescription')
      .eq('organization_id', actor.organizationId)
      .eq('is_public', true).eq('status', 'approved').is('category_id', null)
      .order('id', { ascending: true }).limit(PAGE_SIZE + 1)
    if (data.after) query = query.gt('id', data.after)
    const { data: rows, error } = await query
    if (error) throw new Error('تعذّرت قراءة أصناف المراجعة.')
    const page = (rows ?? []).slice(0, PAGE_SIZE)
    return {
      items: page.map((row) => ({
        id: row.id,
        name: row.name_ar,
        requiresPrescription: row.requires_prescription,
        proposal: proposeCatalogCategory(row.name_ar, row.name_en),
      })),
      next: (rows?.length ?? 0) > PAGE_SIZE ? (page.at(-1)?.id ?? null) : null,
    }
  })
