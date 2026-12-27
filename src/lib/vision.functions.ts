// Authenticated private upload and media linking. External prescription and
// invoice OCR remain held until provider and privacy admission is verified.
// All require an authenticated user; admin operations further check role.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { assertOwnVisionObject } from './vision-storage-policy'
import { ProviderAdmissionRequired } from './ai/runtime/provider-admission-hold'

// ─── SIGNED UPLOAD URL ─────────────────────────────────────────────────────

const uploadBuckets = ['prescriptions', 'invoice-uploads', 'product-images'] as const
type UploadBucket = (typeof uploadBuckets)[number]

export const createVisionUploadUrl = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) =>
    z
      .object({
        bucket: z.enum(uploadBuckets),
        filename: z.string().min(1).max(200),
      })
      .parse(raw),
  )
  .handler(async ({ data, context }) => {
    if (data.bucket === 'product-images') throw new Error('ارفع صور المنتجات عبر الرفع الآمن بالباركود أو صفحة المنتج')
    const safeName = data.filename.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.\./g, '_')
    const path = `${context.userId}/${crypto.randomUUID()}-${safeName}`
    assertOwnVisionObject(context.userId, data.bucket, path)
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
    const { data: signed, error } = await supabaseAdmin.storage
      .from(data.bucket)
      .createSignedUploadUrl(path)
    if (error) throw new Error(error.message)
    return { path, token: signed.token, bucket: data.bucket as UploadBucket }
  })

// External OCR admission is currently unavailable. Preserve authenticated
// ownership and invoice organization authorization checks even on held paths,
// then return a fixed honest result before signing any read URL, obtaining
// provider credentials, reading document data or creating import jobs/rows.
// No file path, filename or extraction is included in a denial.
type VisionHeld = { ok: false; code: 'provider_admission_required'; error: string }
function heldVision(): VisionHeld {
  const hold = new ProviderAdmissionRequired()
  return { ok: false, code: hold.code, error: hold.message }
}

export const analyzePrescriptionImage = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) =>
    z.object({ storagePath: z.string().min(4).max(500) }).parse(raw),
  )
  .handler(async ({ data, context }): Promise<VisionHeld> => {
    assertOwnVisionObject(context.userId, 'prescriptions', data.storagePath)
    return heldVision()
  })

export const analyzeInvoiceImage = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) =>
    z.object({ storagePath: z.string().min(4).max(500), sourceName: z.string().max(200).optional() }).parse(raw),
  )
  .handler(async ({ data, context }): Promise<VisionHeld> => {
    assertOwnVisionObject(context.userId, 'invoice-uploads', data.storagePath)
    const { resolveImportScope } = await import('./import-scope.server')
    await resolveImportScope(context, 'ocr.purchase.draft')
    return heldVision()
  })

// ─── S4: BULK MEDIA LINK BY BARCODE ────────────────────────────────────────

export const linkMediaByBarcode = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) =>
    z
      .object({
        barcode: z.string().min(3).max(60),
        storagePath: z.string().min(4),
        kind: z.enum(['primary', 'gallery', 'thumbnail']).default('gallery'),
      })
      .parse(raw),
  )
  .handler(async ({ data, context }) => {

    const { getActorFromSupabase, requirePermission } = await import('./session.server')
    const actor = await getActorFromSupabase(context.supabase, context.userId)
    requirePermission(actor, 'catalog.write')
    const { data: product, error: productError } = await context.supabase
      .from('catalog_products')
      .select('id, name_ar')
      .eq('barcode', data.barcode)
      .eq('organization_id', actor.organizationId)
      .limit(2)

    if (productError) throw new Error(productError.message)
    const list = (product ?? []) as Array<{ id: string; name_ar: string }>
    if (list.length === 0) {
      return { ok: false as const, error: `لا يوجد منتج بالباركود ${data.barcode}` }
    }
    if (list.length > 1) {
      return { ok: false as const, error: `باركود مكرر (${list.length}) — راجع الكاتالوج` }
    }

    const productRow = list[0]!
    const { registerCatalogImage } = await import('./catalog-media-service.server')
    const inserted = await registerCatalogImage(context, {
      productId: productRow.id, storagePath: data.storagePath, kind: data.kind,
    })
    return {
      ok: true as const, media_id: inserted.id,
      product_id: productRow.id, product_name: productRow.name_ar, status: inserted.status,
    }
  })

// Resolving the barcode and storing the image share the same authenticated
// server workflow as the product editor. Never mint unchecked browser uploads.
export const uploadProductImageByBarcode = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => {
    if (!(raw instanceof FormData)) throw new Error('طلب رفع الصورة غير صالح')
    const input = z.object({
      barcode: z.string().min(3).max(60),
      kind: z.enum(['primary', 'gallery', 'thumbnail']).default('gallery'),
    }).parse({ barcode: raw.get('barcode'), kind: raw.get('kind') ?? 'gallery' })
    const file = raw.get('file')
    if (!(file instanceof Blob)) throw new Error('يرجى اختيار صورة')
    return { ...input, file }
  })
  .handler(async ({ data, context }) => {
    const { getActorFromSupabase, requirePermission } = await import('./session.server')
    const actor = await getActorFromSupabase(context.supabase, context.userId)
    requirePermission(actor, 'catalog.write')
    const { data: products, error } = await context.supabase.from('catalog_products')
      .select('id, name_ar').eq('barcode', data.barcode).eq('organization_id', actor.organizationId).limit(2)
    if (error) throw new Error(error.message)
    if (!products?.length) return { ok: false as const, error: `لا يوجد منتج بالباركود ${data.barcode}` }
    if (products.length > 1) return { ok: false as const, error: `باركود مكرر (${products.length}) — راجع الكاتالوج` }
    const product = products[0]!
    const { uploadCatalogImage } = await import('./catalog-media-service.server')
    const result = await uploadCatalogImage(context, { productId: product.id, kind: data.kind, file: data.file })
    return {
      ok: true as const, media_id: result.id, product_id: product.id,
      product_name: product.name_ar, status: result.status,
    }
  })

// ─── LIST PRODUCTS WITHOUT IMAGES (admin util) ────────────────────────────

export const listProductsMissingImages = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getActorFromSupabase, requirePermission } = await import('./session.server')
    const actor = await getActorFromSupabase(context.supabase, context.userId)
    requirePermission(actor, 'catalog.write')
    const { data: rows, error: qErr } = await context.supabase
      .from('catalog_products')
      .select('id, name_ar, barcode, brand')
      .eq('organization_id', actor.organizationId)
      .eq('status', 'approved')
      .not('barcode', 'is', null)
      .limit(200)
    if (qErr) throw new Error(qErr.message)
    // Filter to those without approved media.

    const ids = ((rows ?? []) as Array<{ id: string }>).map((r) => r.id)
    if (ids.length === 0) return []
    const { data: media, error: mediaError } = await context.supabase
      .from('catalog_product_media')
      .select('product_id')
      .in('product_id', ids)
      .eq('status', 'approved')
    if (mediaError) throw new Error(mediaError.message)
    const withImg = new Set(((media ?? []) as Array<{ product_id: string }>).map((m) => m.product_id))
    return (rows ?? []).filter((r) => !withImg.has((r as { id: string }).id)) as Array<{
      id: string
      name_ar: string
      barcode: string | null
      brand: string | null
    }>
  })
