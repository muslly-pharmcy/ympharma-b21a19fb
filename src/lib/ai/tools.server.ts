// AI Tool Registry — narrow, read-only tools invoked by agents.
// Each tool is server-only, org-scoped, and returns compact JSON-serializable data.
// Table types for our newly created domain tables aren't in the generated
// Supabase types yet, so we cast the admin client through `any` here.
import { createClient } from '@supabase/supabase-js'
import { getPublicSupabaseConfig } from '@/integrations/supabase/public-config'
import { publicCatalogSearchTerms } from '@/lib/public-catalog-search'
import { ilikeContains, sanitizeFilterTerm } from '@/lib/security/postgrest-filter'
import { decimalPublicProductLookup } from './public-product-decimal'
import { hasPermission, type Actor } from '../session.server'
import { inventoryRpcEnabled, scopedCatalogSearch, scopedLowStock, scopedProductRollup, scopedStockPreview } from './inventory-rpc.server'

export interface ToolContext {
  actor: Actor
}

export interface ToolResult {
  ok: boolean
  data?: unknown
  error?: string
}

export type ToolExecutor = (ctx: ToolContext, input: Record<string, unknown>) => Promise<ToolResult>

export interface ToolDefinition {
  key: string
  description: string
  execute: ToolExecutor
}

async function admin() {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return supabaseAdmin as any
}

// Service-role reads bypass RLS. Require the scoped warehouse as well as the
// batch tenant; a mismatched warehouse must not contribute to any total.
async function scopedBatchQuery(actor: Actor, columns: string) {
  const sb = await admin()
  if (!/^[A-Za-z0-9-]+$/.test(actor.organizationId)) throw new Error('Invalid inventory organization scope')
  // Independently validate the warehouse branch and product relationship. A
  // null warehouse branch is a legitimate central warehouse for org-wide staff.
  let query = sb.from('inv_stock_batches')
    .select(columns + ',wh_warehouses!inner(branches()),catalog_products!inner()', { count: 'exact' })
    .eq('organization_id', actor.organizationId)
    .eq('wh_warehouses.organization_id', actor.organizationId)
    .eq('wh_warehouses.branches.organization_id', actor.organizationId)
    .or('branch_id.is.null,branches.not.is.null', { referencedTable: 'wh_warehouses' })
    .or(`organization_id.eq.${actor.organizationId},and(status.eq.approved,is_public.eq.true)`, { referencedTable: 'catalog_products' })
  if (actor.branchId) query = query.eq('wh_warehouses.branch_id', actor.branchId)
  return { query }
}
function checkedBatchRows(result: { data: unknown; error: unknown; count: unknown }, complete: boolean) {
  if (result.error !== null || !Array.isArray(result.data)
    || typeof result.count !== 'number' || !Number.isSafeInteger(result.count)
    || result.count < result.data.length || (complete && result.count !== result.data.length)
    || (result.count > 0 && result.data.length === 0)) return null
  // NUMERIC columns arrive as numbers or decimal strings. Never convert null
  // or invalid numeric input into zero.
  const rows = result.data as Array<Record<string, unknown>>
  if (rows.some((r) => !r || quantityMilli(r.qty_on_hand) === null)) return null
  return { rows, count: result.count }
}
// NUMERIC(14,3): accumulate integer thousandths, not floating point sums.
// Reject unsafe totals rather than reporting inaccurate inventory.
function quantityMilli(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null
  const match = /^(\d+)(?:\.(\d{1,3}))?$/.exec(String(value))
  if (!match) return null
  const milli = Number(match[1]) * 1000 + Number((match[2] ?? '').padEnd(3, '0'))
  return Number.isSafeInteger(milli) ? milli : null
}

const TOOLS: Record<string, ToolDefinition> = {
  search_products: {
    key: 'search_products',
    description:
      'Search private catalog by name, store_code, barcode, or supplier (no stock aggregate). Set publicOnly=true to look up approved public card names only (no tenant stock or clinical claims). Input: { query?: string, code?: string, supplier?: string, limit?: number, publicOnly?: boolean }',
    execute: async ({ actor }, input) => {
      const q = String(input.query ?? '').trim()
      const code = String(input.code ?? '').trim()
      const supplier = String(input.supplier ?? '').trim()
      if (!q && !code && !supplier) {
        return { ok: false, error: 'query, code, or supplier is required' }
      }
      const limit = Math.min(Math.max(Number(input.limit ?? 15), 1), 50)
      if (input.publicOnly === true) {
        if (!q || code || supplier) return { ok: false, error: 'Public lookup needs only a product name or barcode' }
        const terms = [...new Set(publicCatalogSearchTerms(q).map((term) => sanitizeFilterTerm(term)).filter(Boolean))]
        const decimal = decimalPublicProductLookup(q)
        const filters = decimal?.filters ?? terms.flatMap((term) => ['name_ar', 'name_en', 'barcode'].map((column) => ilikeContains(column, term)))
        if (!filters.length) return { ok: false, error: 'Invalid product query' }
        const { url, publishableKey } = getPublicSupabaseConfig()
        if (!url || !publishableKey) return { ok: false, error: 'Public catalog unavailable' }
        const sb = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } })
        const { data, error } = await sb.from('catalog_products')
          .select('id, name_ar, name_en, barcode')
          .eq('status', 'approved').eq('is_public', true)
          .or(filters.join(','))
          .order('id')
          .limit(limit)
        if (error) return { ok: false, error: 'Public catalog unavailable' }
        return { ok: true, data: {
          source: 'approved_public_catalog',
          clinicalVerified: false,
          matches: (data ?? []).filter((row) => !decimal || decimal.accepts([row.name_ar, row.name_en])).map(({ id, name_ar, name_en }) => ({
            id, name_ar, name_en, guidePath: '/product/' + id + '#medication-guide',
          })),
          guidance: 'نتائج بحث فقط. عند تعدد النتائج اطلب الاسم الكامل والتركيز والشكل أو الباركود. لا تستنتج المادة أو الاستخدامات أو التداخلات أو توفر المخزون. عند غياب نشرة محلية مراجعة، أحِل إلى الصيدلي.',
        } }
      }
      if (!hasPermission(actor, 'catalog.read') || !hasPermission(actor, 'inventory.read')) {
        return { ok: false, error: 'Catalog or inventory permission required' }
      }
      if (inventoryRpcEnabled()) {
        try { return { ok: true, data: await scopedCatalogSearch(await admin(), actor, { query: q, code, supplier, limit }) } }
        catch { return { ok: false, error: 'Scoped catalog search unavailable' } }
      }
      // The legacy view contains an organization-wide aggregate, not a branch
      // balance. Scoped staff must use the branch-safe stock tools instead.
      if (actor.branchId) return { ok: false, error: 'Branch stock search unavailable; use public catalog search or a scoped product lookup' }
      const sb = await admin()
      let qb = sb
        .from('store_products')
        .select(
          'id, name, name_ar, name_en, brand, store_code, barcode, price, supplier_name_text, pack_unit, image_url, requires_prescription',
        )
        .eq('organization_id', actor.organizationId)
        .limit(limit)
      if (code) qb = qb.eq('store_code', code)
      if (supplier) qb = qb.ilike('supplier_name_text', `%${supplier}%`)
      if (q) {
        const term = `%${q.replace(/[,()*"']/g, ' ')}%`
        qb = qb.or(
          `name_ar.ilike.${term},name_en.ilike.${term},brand.ilike.${term},generic_name.ilike.${term},barcode.ilike.${term},store_code.ilike.${term}`,
        )
      }
      const { data, error } = await qb
      if (error) return { ok: false, error: error.message }
      return { ok: true, data }
    },
  },
  store_query: {
    key: 'store_query',
    description:
      'Return a compact structured summary of one catalog product (name, price, total on-hand stock, supplier, category, generic name, description, requires_prescription). Input: { productId: string }',
    execute: async ({ actor }, input) => {
      if (!hasPermission(actor, 'catalog.read') || !hasPermission(actor, 'inventory.read')) return { ok: false, error: 'Required inventory permission missing' }
      const pid = String(input.productId ?? '').trim()
      if (!pid) return { ok: false, error: 'productId is required' }
      const sb = await admin()
      const { data: p, error } = await sb
        .from('catalog_products')
        .select(
          'id, name_ar, name_en, brand, manufacturer, generic_name, dosage_form, strength, active_ingredients, description_ar, sbdma_official_price, requires_prescription, agent_name, manufacturer_country, category_id',
        )
        .eq('id', pid)
        .eq('organization_id', actor.organizationId)
        .maybeSingle()
      if (error) return { ok: false, error: error.message }
      if (!p) return { ok: false, error: 'product_not_found' }
      let stock_total: number | null
      let tracked_batch_count: number
      if (inventoryRpcEnabled()) {
        try {
          const result = await scopedProductRollup(sb, actor, pid)
          stock_total = result.stock_total
          tracked_batch_count = result.tracked_batch_count
        } catch { return { ok: false, error: 'Scoped stock total unavailable' } }
      } else {
        const { query } = await scopedBatchQuery(actor, 'qty_on_hand')
        const stock = checkedBatchRows(await query.eq('product_id', pid), true)
        if (!stock) return { ok: false, error: 'Stock total unavailable or incomplete' }
        const totalMilli = stock.rows.reduce((sum, row) => sum + quantityMilli(row.qty_on_hand)!, 0)
        if (!Number.isSafeInteger(totalMilli)) return { ok: false, error: 'Stock total exceeds safe precision' }
        stock_total = stock.count === 0 ? null : totalMilli / 1000
        tracked_batch_count = stock.count
        if (stock_total !== null && quantityMilli(stock_total) !== totalMilli) return { ok: false, error: 'Stock total exceeds safe decimal precision' }
      }
      return {
        ok: true,
        data: {
          name: p.name_ar ?? p.name_en,
          name_en: p.name_en,
          generic_name: p.generic_name,
          brand: p.brand,
          manufacturer: p.manufacturer ?? p.agent_name,
          manufacturer_country: p.manufacturer_country,
          dosage_form: p.dosage_form,
          strength: p.strength,
          active_ingredients: p.active_ingredients,
          description: p.description_ar,
          price_yer: p.sbdma_official_price,
          requires_prescription: p.requires_prescription,
          stock_total,
          stock_total_kind: 'on_hand_not_sellable_availability',
          tracked_batch_count,
        },
      }
    },
  },
  get_product_stock: {
    key: 'get_product_stock',
    description: 'Return on-hand stock per batch for a product. Input: { product_id: string }',
    execute: async ({ actor }, input) => {
      if (!hasPermission(actor, 'inventory.read')) return { ok: false, error: 'Required inventory permission missing' }
      const pid = String(input.product_id ?? '').trim()
      if (!pid) return { ok: false, error: 'product_id is required' }
      if (inventoryRpcEnabled()) {
        try { return { ok: true, data: await scopedStockPreview(await admin(), actor, { product: pid, limit: 20 }) } }
        catch { return { ok: false, error: 'Scoped stock batches unavailable' } }
      }
      const { query } = await scopedBatchQuery(actor, 'warehouse_id,qty_on_hand,qty_reserved,expiry_date')
      const result = checkedBatchRows(await query.eq('product_id', pid).gt('qty_on_hand', 0)
        .order('expiry_date', { ascending: true }).order('id').limit(20), false)
      if (!result) return { ok: false, error: 'Stock batches unavailable' }
      return { ok: true, data: { total_batches: result.count, returned_count: result.rows.length,
        truncated: result.count > result.rows.length, batches: result.rows } }
    },
  },
  list_low_stock: {
    key: 'list_low_stock',
    description: 'List tracked batch products whose total on-hand is at or below a threshold (not products without batches). Input: { threshold?: number }',
    execute: async ({ actor }, input) => {
      if (!hasPermission(actor, 'inventory.read')) return { ok: false, error: 'Required inventory permission missing' }
      const threshold = Number(input.threshold ?? 10)
      if (!Number.isFinite(threshold) || threshold < 0) return { ok: false, error: 'Invalid stock threshold' }
      if (inventoryRpcEnabled()) {
        try { return { ok: true, data: await scopedLowStock(await admin(), actor, threshold) } }
        catch { return { ok: false, error: 'Scoped low-stock totals unavailable' } }
      }
      const { query } = await scopedBatchQuery(actor, 'product_id,qty_on_hand')
      const result = checkedBatchRows(await query, true)
      if (!result) return { ok: false, error: 'Low-stock totals unavailable or incomplete' }
      const totals = new Map<string, number>()
      for (const r of result.rows) {
        if (typeof r.product_id !== 'string' || !r.product_id) return { ok: false, error: 'Invalid stock product' }
        const milli = (totals.get(r.product_id) ?? 0) + quantityMilli(r.qty_on_hand)!
        if (!Number.isSafeInteger(milli) || quantityMilli(milli / 1000) !== milli) return { ok: false, error: 'Stock total exceeds safe precision' }
        totals.set(r.product_id, milli)
      }
      const matching = Array.from(totals.entries())
        .filter(([, milli]) => milli / 1000 <= threshold)
        .sort((a, b) => a[1] - b[1])
      const low = matching.slice(0, 25)
        .map(([product_id, milli]) => ({ product_id, total_on_hand: milli / 1000 }))
      return { ok: true, data: { threshold, tracked_only: true, total_matching: matching.length, returned_count: low.length, truncated: matching.length > low.length, items: low } }
    },
  },
  list_expiring_soon: {
    key: 'list_expiring_soon',
    description: 'List non-expired batches expiring within N days; returns a labelled preview. Input: { days?: number }',
    execute: async ({ actor }, input) => {
      if (!hasPermission(actor, 'inventory.read')) return { ok: false, error: 'Required inventory permission missing' }
      const days = Number(input.days ?? 60)
      if (!Number.isInteger(days) || days < 1 || days > 365) return { ok: false, error: 'Invalid expiry horizon' }
      const today = new Date().toISOString().slice(0, 10)
      if (inventoryRpcEnabled()) {
        try { return { ok: true, data: await scopedStockPreview(await admin(), actor, { days, asOf: today, limit: 50 }) } }
        catch { return { ok: false, error: 'Scoped expiry batches unavailable' } }
      }
      const cutoff = new Date(Date.now() + days * 86400 * 1000).toISOString().slice(0, 10)
      const { query } = await scopedBatchQuery(actor, 'id,product_id,batch_no,expiry_date,qty_on_hand')
      const result = checkedBatchRows(await query.gte('expiry_date', today).lte('expiry_date', cutoff)
        .gt('qty_on_hand', 0).order('expiry_date', { ascending: true }).order('id').limit(50), false)
      if (!result) return { ok: false, error: 'Expiry batches unavailable' }
      return { ok: true, data: { horizon_days: days, total_batches: result.count,
        returned_count: result.rows.length, truncated: result.count > result.rows.length, items: result.rows } }
    },
  },
  ops_snapshot: {
    key: 'ops_snapshot',
    description: 'Snapshot of open POs, active prescriptions, and pending claims for the authorized org or branch.',
    execute: async ({ actor }) => {
      if (!hasPermission(actor, 'purchase.read') || !hasPermission(actor, 'prescription.read') || !hasPermission(actor, 'insurance.read')) {
        return { ok: false, error: 'Operational snapshot permission required' }
      }
      const sb = await admin()
      const org = actor.organizationId
      const branch = actor.branchId
      // The prescription schema has no branch FK, and the other sources only
      // enforce individual FKs. Obtain a bounded exact local branch allowlist;
      // refuse unknown/malformed scopes or changes while computing the snapshot.
      // An atomic service-only RPC is separately maintained as review-only SQL.
      const validId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9-]+$/.test(v)
      if (!validId(org) || (branch !== null && !validId(branch))) return { ok: false, error: 'Operational snapshot unavailable' }
      async function branchIds() {
        let q = sb.from('branches').select('id', { count: 'exact' }).eq('organization_id', org)
        if (branch) q = q.eq('id', branch)
        const result = await q.order('id').limit(101)
        if (result.error !== null || !Array.isArray(result.data) || !Number.isSafeInteger(result.count) || result.count !== result.data.length || result.data.length > 100) throw Error('Incomplete branch scope')
        const ids: string[] = []
        for (const row of result.data as unknown[]) {
          if (!row || typeof row !== 'object' || !('id' in row) || !validId(row.id)) throw Error('Invalid branch scope')
          ids.push(row.id)
        }
        if (new Set(ids).size !== ids.length || (branch && (ids.length !== 1 || ids[0] !== branch))) throw Error('Invalid branch scope')
        return ids.sort()
      }
      try {
        const before = await branchIds()
        let poQuery = sb.from('purchase_orders')
          .select('id,wh_warehouses!inner(id)', { count: 'exact', head: true })
          .eq('organization_id', org).eq('wh_warehouses.organization_id', org)
          .in('status', ['draft', 'submitted', 'approved'])
        let rxQuery = sb.from('hc_prescriptions').select('id', { count: 'exact', head: true })
          .eq('organization_id', org).in('status', ['submitted', 'validated', 'approved'])
        let claimsQuery = sb.from('insv2_claims').select('id', { count: 'exact', head: true })
          .eq('organization_id', org).in('status', ['submitted', 'in_review'])
        if (branch) {
          poQuery = poQuery.eq('wh_warehouses.branch_id', branch)
          rxQuery = rxQuery.eq('branch_id', branch)
          claimsQuery = claimsQuery.eq('branch_id', branch)
        } else if (before.length) {
          const filter = `branch_id.is.null,branch_id.in.(${before.join(',')})`
          poQuery = poQuery.or(filter, { referencedTable: 'wh_warehouses' })
          rxQuery = rxQuery.or(filter)
          claimsQuery = claimsQuery.or(filter)
        } else {
          poQuery = poQuery.is('wh_warehouses.branch_id', null)
          rxQuery = rxQuery.is('branch_id', null)
          claimsQuery = claimsQuery.is('branch_id', null)
        }
        const [po, rx, cl] = await Promise.all([poQuery, rxQuery, claimsQuery])
        for (const result of [po, rx, cl]) {
          if (!result || result.error !== null || typeof result.count !== 'number' || !Number.isSafeInteger(result.count) || result.count < 0) {
            return { ok: false, error: 'Operational snapshot unavailable' }
          }
        }
        if (JSON.stringify(await branchIds()) !== JSON.stringify(before)) return { ok: false, error: 'Operational snapshot unavailable' }
        return { ok: true, data: {
          open_purchase_orders: po.count,
          active_prescriptions: rx.count,
          pending_claims: cl.count,
        } }
      } catch {
        return { ok: false, error: 'Operational snapshot unavailable' }
      }
    },
  },
  get_loyalty_balance: {
    key: 'get_loyalty_balance',
    description: 'Return current loyalty balance/tier for a customer. Input: { customer_id: string }',
    execute: async ({ actor }, input) => {
      const cid = String(input.customer_id ?? '').trim()
      if (!cid) return { ok: false, error: 'customer_id is required' }
      const { hasPermission } = await import('../session.server')
      if (!hasPermission(actor, 'ai.loyalty.read')) return { ok: false, error: 'permission denied' }
      const sb = await admin()
      const { data, error } = await sb.from('crm_loyalty_accounts')
        .select('id, points_balance, points_lifetime_earned, status, tier:crm_loyalty_tiers(name, multiplier)')
        .eq('organization_id', actor.organizationId).eq('customer_id', cid).maybeSingle()
      if (error) return { ok: false, error: 'Loyalty account unavailable' }
      return { ok: true, data: data ?? null }
    },
  },
  customer_loyalty_history: {
    key: 'customer_loyalty_history',
    description: 'Return recent loyalty ledger entries for a customer. Input: { customer_id: string, limit?: number }',
    execute: async ({ actor }, input) => {
      const cid = String(input.customer_id ?? '').trim()
      if (!cid) return { ok: false, error: 'customer_id is required' }
      const { hasPermission } = await import('../session.server')
      if (!hasPermission(actor, 'ai.loyalty.read')) return { ok: false, error: 'permission denied' }
      const limit = Math.min(Math.max(Number(input.limit ?? 20), 1), 100)
      const sb = await admin()
      const { data, error } = await sb.from('crm_loyalty_transactions')
        .select('id, kind, points, reason, created_at')
        .eq('organization_id', actor.organizationId).eq('customer_id', cid)
        .order('created_at', { ascending: false }).limit(limit)
      if (error || !Array.isArray(data)) return { ok: false, error: 'CRM records unavailable' }
      return { ok: true, data }
    },
  },
  suggest_rewards: {
    key: 'suggest_rewards',
    description: 'Suggest rewards the customer can afford right now. Input: { customer_id: string }',
    execute: async ({ actor }, input) => {
      const cid = String(input.customer_id ?? '').trim()
      if (!cid) return { ok: false, error: 'customer_id is required' }
      const { hasPermission } = await import('../session.server')
      if (!hasPermission(actor, 'ai.loyalty.read')) return { ok: false, error: 'permission denied' }
      const sb = await admin()
      const { data: acc, error: accountError } = await sb.from('crm_loyalty_accounts')
        .select('points_balance').eq('organization_id', actor.organizationId).eq('customer_id', cid).maybeSingle()
      if (accountError || !acc || acc.points_balance == null || !Number.isSafeInteger(Number(acc.points_balance)) || Number(acc.points_balance) < 0) return { ok: false, error: 'Loyalty balance unavailable' }
      const balance = Number(acc.points_balance)
      const { data: rewards, error: rewardError } = await sb.from('crm_reward_catalog')
        .select('id, code, name, points_cost, stock')
        .eq('organization_id', actor.organizationId).eq('is_active', true)
        .lte('points_cost', balance).order('points_cost', { ascending: false }).limit(10)
      if (rewardError || !Array.isArray(rewards)) return { ok: false, error: 'Rewards unavailable' }
      return { ok: true, data: { balance, suggestions: rewards } }
    },
  },
  campaign_statistics: {
    key: 'campaign_statistics',
    description: 'Aggregate campaign stats for the org. Input: { limit?: number }',
    execute: async ({ actor }, input) => {
      const { hasPermission } = await import('../session.server')
      if (!hasPermission(actor, 'ai.campaign.read')) return { ok: false, error: 'permission denied' }
      const limit = Math.min(Math.max(Number(input.limit ?? 20), 1), 100)
      const sb = await admin()
      const { data, error } = await sb.from('crm_campaigns')
        .select('id, code, name, status, audience_size, sent_count, failed_count, channel, created_at')
        .eq('organization_id', actor.organizationId).order('created_at', { ascending: false }).limit(limit)
      if (error || !Array.isArray(data)) return { ok: false, error: 'CRM records unavailable' }
      return { ok: true, data }
    },
  },
  segment_preview: {
    key: 'segment_preview',
    description: 'Preview a segment (existing) by id. Input: { segment_id: string }',
    execute: async ({ actor }, input) => {
      const sid = String(input.segment_id ?? '').trim()
      if (!sid) return { ok: false, error: 'segment_id is required' }
      const { hasPermission } = await import('../session.server')
      if (!hasPermission(actor, 'ai.campaign.read')) return { ok: false, error: 'permission denied' }
      const sb = await admin()
      const { data: seg, error } = await sb.from('crm_segments')
        .select('id, name, member_count, last_recalculated_at')
        .eq('organization_id', actor.organizationId).eq('id', sid).maybeSingle()
      if (error) return { ok: false, error: 'Segment unavailable' }
      return { ok: true, data: seg ?? null }
    },
  },
  recommend_campaign: {
    key: 'recommend_campaign',
    description: 'Suggest a channel + template angle for a segment based on its size and existing campaign history.',
    execute: async ({ actor }, input) => {
      const sid = String(input.segment_id ?? '').trim()
      const { hasPermission } = await import('../session.server')
      if (!hasPermission(actor, 'ai.campaign.read')) return { ok: false, error: 'permission denied' }
      const sb = await admin()
      const { data: seg, error } = await sb.from('crm_segments').select('member_count')
        .eq('organization_id', actor.organizationId).eq('id', sid).maybeSingle()
      if (error || !seg || seg.member_count == null || !Number.isSafeInteger(Number(seg.member_count)) || Number(seg.member_count) < 0) return { ok: false, error: 'Segment size unavailable' }
      const size = Number(seg.member_count)
      const channel = size > 500 ? 'email' : size > 100 ? 'sms' : 'whatsapp'
      const angle = size > 500 ? 'newsletter (email)' : size > 100 ? 'promo alert (sms)' : 'personal outreach (whatsapp)'
      return { ok: true, data: { segment_size: size, recommended_channel: channel, angle } }
    },
  },
  validate_coupon: {
    key: 'validate_coupon',
    description: 'Validate a coupon code without redeeming it. Input: { code: string }',
    execute: async ({ actor }, input) => {
      const code = String(input.code ?? '').trim().toUpperCase()
      if (!code) return { ok: false, error: 'code required' }
      const { hasPermission } = await import('../session.server')
      if (!hasPermission(actor, 'campaign.read')) return { ok: false, error: 'permission denied' }
      const sb = await admin()
      const { data: cc, error } = await sb.from('crm_coupon_codes')
        .select('id, code, usage_limit, usage_count, is_active, expires_at, coupon_id, crm_coupons(status, expires_at, starts_at, name)')
        .eq('organization_id', actor.organizationId).eq('code', code).maybeSingle()
      if (error) return { ok: false, error: 'Coupon validation unavailable' }
      if (!cc) return { ok: true, data: { valid: false, reason: 'not_found' } }
      const now = new Date()
      if (!cc.is_active) return { ok: true, data: { valid: false, reason: 'inactive' } }
      if (cc.expires_at && new Date(cc.expires_at) < now) return { ok: true, data: { valid: false, reason: 'expired' } }
      if (cc.usage_limit != null && cc.usage_count >= cc.usage_limit) return { ok: true, data: { valid: false, reason: 'exhausted' } }
      const coup = (cc as { crm_coupons?: { status: string; expires_at: string | null; starts_at: string | null; name: string } }).crm_coupons
      if (coup && coup.status !== 'active') return { ok: true, data: { valid: false, reason: 'coupon_disabled' } }
      return { ok: true, data: { valid: true, coupon: coup?.name ?? null } }
    },
  },
  promotion_statistics: {
    key: 'promotion_statistics',
    description: 'Aggregate active promotions and recent redemption counts.',
    execute: async ({ actor }) => {
      const { hasPermission } = await import('../session.server')
      if (!hasPermission(actor, 'campaign.read')) return { ok: false, error: 'permission denied' }
      const sb = await admin()
      const [{ data: promos, error: promoError }, { data: recent, error: recentError }] = await Promise.all([
        sb.from('crm_promotions').select('id, code, kind, status, usage_count, usage_limit')
          .eq('organization_id', actor.organizationId).order('usage_count', { ascending: false }).limit(20),
        sb.from('crm_promotion_redemptions').select('promotion_id, discount_amount, redeemed_at')
          .eq('organization_id', actor.organizationId).order('redeemed_at', { ascending: false }).limit(50),
      ])
      if (promoError || recentError || !Array.isArray(promos) || !Array.isArray(recent)) return { ok: false, error: 'Promotion statistics unavailable' }
      const totalDiscount = ((recent ?? []) as Array<{ discount_amount: number }>).reduce((s, r) => s + Number(r.discount_amount || 0), 0)
      return { ok: true, data: { promotions: promos ?? [], recent_discount_total: Math.round(totalDiscount * 100) / 100, recent_count: (recent ?? []).length } }
    },
  },
  suggest_promotions: {
    key: 'suggest_promotions',
    description: 'Suggest active promotions applicable to a category or a specific customer tier.',
    execute: async ({ actor }, input) => {
      const category = input.category ? String(input.category) : null
      const tier = input.tier ? String(input.tier) : null
      const { hasPermission } = await import('../session.server')
      if (!hasPermission(actor, 'campaign.read')) return { ok: false, error: 'permission denied' }
      const sb = await admin()
      const { data, error } = await sb.from('crm_promotions').select('id, code, name, kind, config, priority, stackable')
        .eq('organization_id', actor.organizationId).eq('status', 'active').order('priority', { ascending: true }).limit(15)
      if (error || !Array.isArray(data)) return { ok: false, error: 'Promotion suggestions unavailable' }
      const rows = ((data ?? []) as Array<{ kind: string; config: Record<string, unknown>; code: string; name: string; priority: number; stackable: boolean }>)
      const matches = rows.filter((p) => {
        if (category && p.kind === 'category_discount') return String(p.config?.category ?? '') === category
        if (tier && p.kind === 'tier_discount') return String(p.config?.tier ?? '') === tier
        return true
      })
      return { ok: true, data: matches }
    },
  },
}

export function getTool(key: string): ToolDefinition | undefined {
  return TOOLS[key]
}

export function listTools(): ToolDefinition[] {
  return Object.values(TOOLS)
}


