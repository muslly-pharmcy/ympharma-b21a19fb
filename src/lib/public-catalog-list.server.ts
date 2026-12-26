import type { getPublicSupabase } from './supabase-public.server'
import { listProductsInputSchema } from '@/domain/catalog/schemas'
import { publicCatalogSearchTerms } from './public-catalog-search'
import { readPublicCatalogPage } from './public-catalog-page'

// Shared by the server handler and isolated actual transport tests. All
// queries (including 416 count recovery) are built from the same public gate.
export async function fetchPublicCatalogPage(
  supabase: ReturnType<typeof getPublicSupabase>,
  raw: unknown,
  columns: string,
) {
  const data = listProductsInputSchema.parse(raw ?? {})
  const from = (data.page - 1) * data.pageSize
  const to = from + data.pageSize - 1
  const terms = data.search ? publicCatalogSearchTerms(data.search) : []
  if (data.search && !terms.length) return { rows: [], total: 0 }
  const fields = ['name_ar', 'name_en', 'generic_name', 'brand', 'barcode']
  const filtered = (head = false) => {
    let q = supabase
      .from('catalog_products')
      .select(head ? 'id' : columns, { count: 'exact', head })
      .eq('is_public', true)
      .eq('status', 'approved')
    if (data.categoryId) q = q.eq('category_id', data.categoryId)
    if (terms.length) q = q.or(terms.flatMap((term) => fields.map((field) => `${field}.ilike.%${term}%`)).join(','))
    return q
  }
  const reply = await filtered()
    .order('updated_at', { ascending: false })
    .order('id', { ascending: true })
    .range(from, to)
  const result = await readPublicCatalogPage(reply, from, data.pageSize, () => filtered(true))
  if (result.unavailable) console.error('[listProducts] public page unavailable', reply.error?.code ?? 'COUNT_OR_RANGE_NOT_VERIFIED')
  return result
}
