// Public storefront request intake: prescription uploads, chronic refill
// subscriptions, health bundle orders, and lightweight AI/tools telemetry.
// All handlers are public by design (visitors have no account) — every write
// is validated, size-bounded, and never reads data back to the client.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prescriptionSchema, refillSchema, bundleOrderSchema } from './store-request-schemas'

/** Submit a prescription photo + contact details. Staff preview requires fresh authorization. */
export const submitPrescriptionUpload = createServerFn({ method: 'POST' })
  .validator((raw: unknown) => prescriptionSchema.parse(raw))
  .handler(async ({ data }) => {
    const { submitPrescriptionUploadServer } = await import('./store-requests.server')
    return submitPrescriptionUploadServer(data)
  })

/** One-click monthly refill reminder subscription for chronic medication. */
export const subscribeRefillReminder = createServerFn({ method: 'POST' })
  .validator((raw: unknown) => refillSchema.parse(raw))
  .handler(async ({ data }) => {
    const { subscribeRefillReminderServer } = await import('./store-requests.server')
    return subscribeRefillReminderServer(data)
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

/** Order a curated health bundle. */
export const orderHealthBundle = createServerFn({ method: 'POST' })
  .validator((raw: unknown) => bundleOrderSchema.parse(raw))
  .handler(async ({ data }) => {
    const { orderHealthBundleServer } = await import('./store-requests.server')
    return orderHealthBundleServer(data)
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
