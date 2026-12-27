import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  listProductsInputSchema,
  type CatalogCategory,
  catalogBarcodeSchema,
  publicCatalogProductSchema,
  staffCatalogProductSchema,
  sharedStaffCatalogProductSchema,
  type StaffCatalogProduct,
  type PublicCatalogProduct,
  type ListProductsResult,
} from '@/domain/catalog/schemas'
import { publicCatalogSearchTerms } from './public-catalog-search'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { signCatalogMedia, type CatalogMediaReference } from './catalog-media-policy'


// `catalog_products` has column-level SELECT grants for `anon`, so `select('*')`
// fails with "permission denied for table catalog_products". Public reads must
// project only the anon-readable columns.
const PUBLIC_PRODUCT_FIELDS = [
  'id',
  'category_id',
  'name_ar',
  'name_en',
  'generic_name',
  'brand',
  'manufacturer',
  'manufacturer_country',
  'barcode',
  'active_ingredients',
  'dosage_form',
  'strength',
  'status',
  'is_public',
  'requires_prescription',
  'store_code',
  'pack_unit',
  'image_url',
  'created_at',
  'updated_at',
] as const

const PUBLIC_PRODUCT_COLUMNS = PUBLIC_PRODUCT_FIELDS.join(',')
const STAFF_PRODUCT_COLUMNS = `${PUBLIC_PRODUCT_COLUMNS},description_ar,description_en,organization_id`

// Zod object projections strip unknown keys and reject non-scalar identity
// fields and nested ingredient objects, even if a backend returns them.
function publicProduct(row: unknown, requestedId?: string): PublicCatalogProduct | null {
  const parsed = publicCatalogProductSchema.safeParse(row)
  return parsed.success && (!requestedId || parsed.data.id === requestedId)
    ? parsed.data : null
}
function productBarcodes(rows: unknown, productId: string) {
  if (!Array.isArray(rows)) return []
  return rows.flatMap((row) => {
    const parsed = catalogBarcodeSchema.safeParse(row)
    return parsed.success && parsed.data.product_id === productId ? [parsed.data] : []
  })
}

const sel = (s: string): string => (s === '*' ? '*' : s)


// Wave R1.2 — Public Function Review.
// Verdict: Public by design (storefront browse). Hardened so the server
// always enforces the public gate (is_public AND status='approved'); the
// `publicOnly` input flag is accepted for compat but cannot be turned off
// from the client. Internal catalog surfaces must use authenticated fns.
export const listProducts = createServerFn({ method: 'GET' })
  .validator((raw: unknown) => listProductsInputSchema.parse(raw ?? {}))
  .handler(async ({ data }): Promise<ListProductsResult> => {
    const { getPublicSupabase } = await import('./supabase-public.server')
    const supabase = getPublicSupabase()

    const from = (data.page - 1) * data.pageSize
    const to = from + data.pageSize - 1

    let q = supabase
      .from('catalog_products')
      .select(PUBLIC_PRODUCT_COLUMNS, { count: 'exact' })
      .eq('is_public', true)
      .eq('status', 'approved')
      .order('updated_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to)

    if (data.categoryId) q = q.eq('category_id', data.categoryId)
    if (data.search) {
      const terms = publicCatalogSearchTerms(data.search)
      if (!terms.length) return { items: [], total: 0, page: data.page, pageSize: data.pageSize }
      const fields = ['name_ar', 'name_en', 'generic_name', 'brand', 'barcode']
      q = q.or(terms.flatMap((term) => fields.map((field) => `${field}.ilike.%${term}%`)).join(','))
    }

    const { data: rows, error, count } = await q
    if (error) {
      console.error('[listProducts]', error)
      return { items: [], total: 0, page: data.page, pageSize: data.pageSize, unavailable: true }
    }
    const items: PublicCatalogProduct[] = []
    for (const row of rows ?? []) {
      const product = publicProduct(row)
      if (!product || (data.categoryId && product.category_id !== data.categoryId)) {
        // A malformed page is not a verified empty catalog. Do not sign
        // media or expose counts/rows from an inconsistent response.
        return { items: [], total: 0, page: data.page, pageSize: data.pageSize, unavailable: true }
      }
      items.push(product)
    }

    // Bulk-fetch primary image (or first media) per product and sign URLs.
    if (items.length > 0) {
      try {
        const { isSupabaseAdminConfigured, supabaseAdmin } = await import(
          '@/integrations/supabase/client.server'
        )
        if (isSupabaseAdminConfigured()) {
          const ids = items.map((p) => p.id)
          const { data: media, error: mediaError } = await supabaseAdmin
            .from('catalog_product_media')
            .select('product_id, storage_bucket, storage_path, kind, sort_order, status')
            .in('product_id', ids)
            .eq('status', 'approved')
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: false })
          if (mediaError) throw mediaError
          const candidates = (media ?? []) as CatalogMediaReference[]
          await Promise.all(items.map(async (product) => {
            const rows = candidates.filter((m) => m.product_id === product.id)
              .sort((a, b) => Number(b.kind === 'primary') - Number(a.kind === 'primary'))
            for (const mediaRow of rows) {
              const url = await signCatalogMedia(supabaseAdmin.storage, product.id, mediaRow)
              if (url) { product.primary_image_url = url; break }
            }
          }))
        }
      } catch (e) {
        console.warn('[listProducts] image signing skipped:', (e as Error).message)
      }
    }

    return {
      items,
      total: count ?? 0,
      page: data.page,
      pageSize: data.pageSize,
    }
  })

// ---------- AI: Product summary via Kernel ----------
// Authenticated. Uses the org-scoped Kernel dispatch with the
// `catalog_advisor` agent + `store_query` tool. Never bypasses Safety/Budget.
export const getProductAiSummary = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) =>
    z.object({ productId: z.string().uuid() }).parse(raw),
  )
  .handler(async ({ data }) => {
    const { dispatch } = await import('./ai/runtime/kernel.server')
    const { getActor } = await import('./session.server')
    const actor = await getActor()
    const res = await dispatch(actor, {
      agentKey: 'catalog_advisor',
      input: `اشرح لي هذا المنتج (المعرف: ${data.productId}) باستخدام أداة store_query.`,
      toolInputs: { store_query: { productId: data.productId } },
      tier: 'fast',
    })
    return {
      output: res.output,
      model: res.model,
      toolsUsed: res.toolsUsed,
      latencyMs: res.latencyMs,
    }
  })

// Public by design (product detail page). Server enforces the same
// is_public AND status='approved' gate so unpublished drafts stay hidden
// even if a UUID leaks.
export const getProduct = createServerFn({ method: 'GET' })
  .validator((raw: unknown) =>
    z.object({ id: z.string().uuid() }).parse(raw),
  )
  .handler(async ({ data }) => {
    const { getPublicSupabase } = await import('./supabase-public.server')
    const supabase = getPublicSupabase()

    const { data: product, error } = await supabase
      .from('catalog_products')
      .select(PUBLIC_PRODUCT_COLUMNS)
      .eq('id', data.id)
      .eq('is_public', true)
      .eq('status', 'approved')
      .maybeSingle()

    if (error || !product) return null
    const projected = publicProduct(product, data.id)
    if (!projected) return null

    const { data: barcodes } = await supabase.from('catalog_barcodes')
      .select('id, product_id, barcode, symbology, is_primary').eq('product_id', data.id)
    return { product: projected, barcodes: productBarcodes(barcodes, data.id) }
  })

// Authenticated catalog detail can read its own drafts. Shared public products
// remain readable without silently acquiring an organization owner.
export const getAdminProductDetail = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => z.object({ id: z.string().uuid() }).parse(raw))
  .handler(async ({ data, context }) => {
    const { getActorFromSupabase, requirePermission, hasPermission } = await import('./session.server')
    const actor = await getActorFromSupabase(context.supabase, context.userId)
    requirePermission(actor, 'catalog.read')
    // Raw catalog prose belongs to an explicitly owned staff record. A
    // public/shared product visible to another org is identity-only.
    const owned = await context.supabase.from('catalog_products')
      .select(STAFF_PRODUCT_COLUMNS).eq('id', data.id)
      .eq('organization_id', actor.organizationId).maybeSingle()
    if (owned.error) throw new Error(owned.error.message)
    let product: StaffCatalogProduct
    let ownOrg = false
    if (owned.data) {
      const parsed = staffCatalogProductSchema.safeParse(owned.data)
      if (!parsed.success || parsed.data.id !== data.id ||
          parsed.data.organization_id !== actor.organizationId) return null
      product = parsed.data
      ownOrg = true
    } else {
      const shared = await context.supabase.from('catalog_products')
        .select(`${PUBLIC_PRODUCT_COLUMNS},organization_id`).eq('id', data.id)
        .eq('is_public', true).eq('status', 'approved').maybeSingle()
      if (shared.error) throw new Error(shared.error.message)
      if (!shared.data) return null
      const parsed = sharedStaffCatalogProductSchema.safeParse(shared.data)
      if (!parsed.success || parsed.data.id !== data.id) return null
      // Keep the staff DTO contract while withholding unreviewed copy from
      // a public fallback, even if the response unexpectedly includes it.
      product = {
        ...parsed.data, description_ar: null, description_en: null,
      }
    }
    const { data: barcodes, error } = await context.supabase.from('catalog_barcodes')
      .select('id, product_id, barcode, symbology, is_primary').eq('product_id', data.id)
    if (error) throw new Error(error.message)
    return { product, barcodes: productBarcodes(barcodes, data.id), canManageImages: ownOrg && hasPermission(actor, 'catalog.write') }
  })

export const listCategories = createServerFn({ method: 'GET' }).handler(
  async (): Promise<CatalogCategory[]> => {
    const { getPublicSupabase } = await import('./supabase-public.server')
    const supabase = getPublicSupabase()
    const { data, error } = await supabase
      .from('catalog_categories')
      .select(sel('*'))
      .is('organization_id', null)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
    if (error) {
      console.error('[listCategories]', error)
      return []
    }
    return (data ?? []) as unknown as CatalogCategory[]
  },
)
