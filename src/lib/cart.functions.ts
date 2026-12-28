import { publicCartProductEligible } from './cart-review-policy'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'

const addInput = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().min(1).max(99).default(1),
})

const idInput = z.object({ itemId: z.string().uuid() })

function matchingCartRow(row: unknown, userId: string, productId: string, itemId?: string, quantity?: number): row is {id: string; user_id: string; product_id: string; quantity: number} {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return false
  const r = row as Record<string, unknown>
  return typeof r.id === 'string' && z.string().uuid().safeParse(r.id).success &&
    r.user_id === userId && r.product_id === productId &&
    (itemId === undefined || r.id === itemId) &&
    typeof r.quantity === 'number' && Number.isInteger(r.quantity) && r.quantity >= 1 && r.quantity <= 99 &&
    (quantity === undefined || r.quantity === quantity)
}

export interface CartItemRow {
  id: string
  product_id: string
  quantity: number
  added_at: string
  updated_at: string
  product: {
    id: string
    name_ar: string
    brand: string | null
    strength: string | null
    barcode: string | null
    requires_prescription: boolean | null
    status: string | null
    is_public: boolean | null
    sbdma_official_price: number | null
  } | null
}

export const listCart = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<CartItemRow[]> => {
    const { supabase, userId } = context
    const { data, error } = await supabase
      .from('cart_items')
      .select(
        'id, product_id, quantity, added_at, updated_at, product:catalog_products(id, name_ar, brand, strength, barcode, requires_prescription, status, is_public, sbdma_official_price)',
      )
      .eq('user_id', userId)
      .order('added_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []) as unknown as CartItemRow[]
  })

export const addToCart = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => addInput.parse(raw))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context

    // Verify product exists and is OTC before insert (better error than the DB trigger).
    const { data: product, error: pErr } = await supabase
      .from('catalog_products')
      .select('id, name_ar, requires_prescription, status, is_public')
      .eq('id', data.productId)
      .maybeSingle()
    if (pErr) throw new Error(pErr.message)
    if (!product) throw new Error('المنتج غير موجود')
    if (!publicCartProductEligible(data.productId, product)) {
      throw new Error('هذا الصنف يحتاج مراجعة الصيدلي لتأكيد متطلبات الطلب')
    }

    // Upsert (increment quantity if row exists).
    const { data: existing, error: existingError } = await supabase
      .from('cart_items')
      .select('id, user_id, product_id, quantity')
      .eq('user_id', userId)
      .eq('product_id', data.productId)
      .maybeSingle()

    if (existingError) throw new Error(existingError.message)
    if (existing) {
      if (!matchingCartRow(existing, userId, data.productId)) throw new Error('تعذّر التحقق من الصنف في السلة')
      const nextQty = Math.min(99, existing.quantity + data.quantity)
      const { data: updated, error } = await supabase
        .from('cart_items')
        .update({ quantity: nextQty })
        .eq('id', existing.id).eq('user_id', userId).eq('product_id', data.productId).eq('quantity', existing.quantity)
        .select('id, user_id, product_id, quantity').maybeSingle()
      if (error) throw new Error(error.message)
      if (!matchingCartRow(updated, userId, data.productId, existing.id, nextQty)) throw new Error('تغيّرت السلة أو تعذّر تأكيد التعديل؛ أعد تحميلها')
      return { ok: true, itemId: existing.id, quantity: nextQty }
    }

    const { data: inserted, error } = await supabase
      .from('cart_items')
      .insert({ user_id: userId, product_id: data.productId, quantity: data.quantity })
      .select('id, user_id, product_id, quantity')
      .single()
    if (error) throw new Error(error.message)
    if (!matchingCartRow(inserted, userId, data.productId, undefined, data.quantity)) throw new Error('تعذّر تأكيد إضافة الصنف؛ أعد تحميل السلة')
    return { ok: true, itemId: inserted.id, quantity: inserted.quantity }
  })

export const removeFromCart = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => idInput.parse(raw))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from('cart_items')
      .delete()
      .eq('id', data.itemId).eq('user_id', context.userId)
    if (error) throw new Error(error.message)
    return { ok: true }
  })

export const setCartQuantity = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) =>
    z.object({ itemId: z.string().uuid(), quantity: z.number().int().min(1).max(99) }).parse(raw),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context
    const { data: item, error: itemError } = await supabase.from('cart_items')
      .select('id, user_id, product_id, quantity').eq('id', data.itemId).eq('user_id', userId).maybeSingle()
    if (itemError) throw new Error(itemError.message)
    if (!item || !matchingCartRow(item, userId, item.product_id, data.itemId)) throw new Error('تعذّر التحقق من الصنف في السلة')
    const { data: product, error: productError } = await supabase.from('catalog_products')
      .select('id, requires_prescription, status, is_public').eq('id', item.product_id).maybeSingle()
    if (productError) throw new Error(productError.message)
    if (!publicCartProductEligible(item.product_id, product)) throw new Error('هذا الصنف يحتاج مراجعة الصيدلي لتأكيد متطلبات الطلب')
    const { data: updated, error } = await supabase
      .from('cart_items')
      .update({ quantity: data.quantity })
      .eq('id', data.itemId).eq('user_id', userId).eq('product_id', item.product_id).eq('quantity', item.quantity)
      .select('id, user_id, product_id, quantity').maybeSingle()
    if (error) throw new Error(error.message)
    if (!matchingCartRow(updated, userId, item.product_id, data.itemId, data.quantity)) throw new Error('تغيّرت السلة أو تعذّر تأكيد التعديل؛ أعد تحميلها')
    return { ok: true }
  })
