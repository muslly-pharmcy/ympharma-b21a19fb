// Public storefront request intake: prescription uploads, chronic refill
// subscriptions, health bundle orders, and lightweight AI/tools telemetry.
// All handlers are public by design (visitors have no account) — every write
// is validated, size-bounded, and never reads data back to the client.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

const phoneSchema = z
  .string()
  .trim()
  .min(6, 'رقم الهاتف غير صالح')
  .max(30)
  .regex(/^[0-9+\-\s()]+$/, 'رقم الهاتف غير صالح')

const nameSchema = z.string().trim().min(2, 'الاسم قصير جداً').max(120)

const prescriptionSchema = z.object({
  fullName: nameSchema,
  phone: phoneSchema,
  notes: z.string().trim().max(1000).optional(),
  fileName: z.string().trim().max(200).optional(),
  /** data:image/...;base64,xxx */
  fileData: z.string().max(9_000_000).optional(),
})

/** Legacy guest prescription intake is held until protected storage and staff access are verified. */
export const submitPrescriptionUpload = createServerFn({ method: 'POST' })
  .validator((raw: unknown) => prescriptionSchema.parse(raw))
  .handler(async (): Promise<{ id: string }> => {
    throw new Error('رفع الوصفات غير متاح حاليًا. تواصل مع الصيدلي لمعرفة طريقة التسليم الآمنة.')
  })

const refillSchema = z.object({
  fullName: nameSchema,
  phone: phoneSchema,
  productId: z.string().uuid().optional(),
  productName: z.string().trim().max(200).optional(),
  conditionTag: z.string().trim().max(60).optional(),
})

/** One-click monthly refill reminder subscription for chronic medication. */
export const subscribeRefillReminder = createServerFn({ method: 'POST' })
  .validator((raw: unknown) => refillSchema.parse(raw))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
    const { error } = await supabaseAdmin.from('store_refill_subscriptions').insert({
      full_name: data.fullName,
      phone: data.phone,
      product_id: data.productId ?? null,
      product_name: data.productName ?? null,
      condition_tag: data.conditionTag ?? null,
    })
    if (error) throw new Error('تعذّر تفعيل التذكير، حاول مرة أخرى')

    const { syncCrmEvent } = await import('@/lib/integrations/google-sheets/sync.server')
    void syncCrmEvent({
      source: 'inquiry',
      category: 'تذكير إعادة تعبئة',
      fullName: data.fullName,
      phone: data.phone,
      details: `اشتراك تذكير شهري — ${data.productName ?? 'دواء مزمن'}`,
    })
    return { ok: true }
  })

/** Public list of active health bundles with their items. */
export const listHealthBundles = createServerFn({ method: 'GET' }).handler(async () => {
  const { getPublicSupabase } = await import('./supabase-public.server')
  const supabase = getPublicSupabase()
  const { data: bundles, error } = await supabase
    .from('store_health_bundles')
    .select('id, slug, title_ar, description_ar')
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
  if (error) return []
  const ids = (bundles ?? []).map((b) => b.id as string)
  if (!ids.length) return []
  const { data: items } = await supabase
    .from('store_health_bundle_items')
    .select('id, bundle_id, label_ar, quantity, product_id')
    .in('bundle_id', ids)
  return (bundles ?? []).map((b) => ({
    id: b.id,
    slug: b.slug,
    title_ar: b.title_ar,
    description_ar: b.description_ar,
    items: (items ?? []).filter((i) => i.bundle_id === b.id),
  }))
})

const bundleOrderSchema = z.object({
  bundleId: z.string().uuid(),
  bundleTitle: z.string().trim().max(200).optional(),
  fullName: nameSchema,
  phone: phoneSchema,
  notes: z.string().trim().max(500).optional(),
})

/** Order a curated health bundle. */
export const orderHealthBundle = createServerFn({ method: 'POST' })
  .validator((raw: unknown) => bundleOrderSchema.parse(raw))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
    const { data: bundle, error: bundleError } = await supabaseAdmin.from('store_health_bundles')
      .select('id, title_ar').eq('id', data.bundleId).eq('is_active', true).maybeSingle()
    if (bundleError) throw new Error('تعذّر التحقق من الباقة، حاول مرة أخرى')
    if (!bundle) throw new Error('هذه الباقة غير متاحة للطلب')
    const { error } = await supabaseAdmin.from('store_bundle_orders').insert({
      bundle_id: bundle.id,
      bundle_title: bundle.title_ar,
      full_name: data.fullName,
      phone: data.phone,
      notes: data.notes ?? null,
    })
    if (error) throw new Error('تعذّر إرسال الطلب، حاول مرة أخرى')

    const { syncCrmEvent } = await import('@/lib/integrations/google-sheets/sync.server')
    void syncCrmEvent({
      source: 'order',
      category: 'باقة صحية',
      fullName: data.fullName,
      phone: data.phone,
      details: `طلب باقة: ${bundle.title_ar}${data.notes ? ` — ${data.notes}` : ''}`,
    })
    return { ok: true }
  })

const widgetEventSchema = z.object({
  kind: z.enum(['assistant_open', 'assistant_message', 'tool_bmi', 'tool_pediatric', 'tool_interactions', 'rx_modal_open']),
  sessionId: z.string().trim().max(64).optional(),
  meta: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
})

/** Anonymous usage telemetry for the storefront assistant and calculators. */
export const logWidgetEvent = createServerFn({ method: 'POST' })
  .validator((raw: unknown) => widgetEventSchema.parse(raw))
  .handler(async ({ data }) => {
    try {
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
      await supabaseAdmin.from('ai_widget_events').insert({
        kind: data.kind,
        session_id: data.sessionId ?? null,
        meta: (data.meta ?? {}) as never,
      })
    } catch {
      /* telemetry is best-effort */
    }
    return { ok: true }
  })
