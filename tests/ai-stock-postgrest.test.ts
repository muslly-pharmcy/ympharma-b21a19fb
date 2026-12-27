import { describe, expect, it, vi } from 'vitest'
vi.mock('@/integrations/supabase/client.server', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return { supabaseAdmin: createClient('http://127.0.0.1:3100', 'synthetic-local-only', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input, init) => {
      const target = new URL(String(input))
      if (target.origin !== 'http://127.0.0.1:3100' || !target.pathname.startsWith('/rest/v1/')) {
        throw new Error('Unexpected fixture target')
      }
      target.pathname = target.pathname.replace('/rest/v1/', '/')
      // Standalone PostgREST fixture has no API gateway or JWT issuer;
      // all requests use its restricted fixture_reader role. Never carry a
      // fake Supabase bearer or API key into the direct fixture.
      const headers = new Headers(init?.headers)
      headers.delete('authorization')
      headers.delete('apikey')
      const response = await fetch(target, { ...init, headers })
      if (!response.ok) console.error('Synthetic PostgREST response', response.status, await response.clone().text())
      return response
    } },
  }) }
})
import { getTool } from '@/lib/ai/tools.server'
import type { Actor } from '@/lib/session.server'
const actor = { organizationId: 'org-a', branchId: 'a-one', orgRole: 'pharmacist', roles: [] } as Actor
const call = (key: string, input: Record<string, unknown>, scope = actor) => getTool(key)!.execute({ actor: scope }, input)
describe.skipIf(process.env.CATALOG_FIXTURE_POSTGREST !== '1')('inventory tool HTTP contract on isolated PostgREST', () => {
  it('counts a branch, returns a bounded preview, and excludes cross-tenant and other branch rows', async () => {
    const result = await call('get_product_stock', { product_id: 'stock-p' })
    expect(result).toMatchObject({ ok: true, data: { total_batches: 1200, returned_count: 20, truncated: true } })
    const data = result.data as { batches: Array<{ warehouse_id: string; qty_on_hand: number }> }
    expect(data.batches).toHaveLength(20)
    expect(data.batches.every(b => b.warehouse_id === 'a-wh1' && Number(b.qty_on_hand) === 0.125)).toBe(true)
  })
  it('does not report an incomplete total under the REST row ceiling', async () => {
    expect(await call('list_low_stock', { threshold: 1000 })).toMatchObject({ ok: false })
  })
  it('reports an exact total for an independently scoped branch', async () => {
    expect(await call('list_low_stock', { threshold: 10 }, { ...actor, branchId: 'a-two' }))
      .toMatchObject({ ok: true, data: { total_matching: 1, returned_count: 1, truncated: false, items: [{ product_id: 'stock-p', total_on_hand: 5 }] } })
  })
  it('does not reveal other tenant stock for a known product identifier', async () => {
    expect(await call('get_product_stock', { product_id: 'other-stock' }))
      .toMatchObject({ ok: true, data: { total_batches: 0, returned_count: 0, truncated: false, batches: [] } })
  })
  it('denies foreign private product and foreign branch even when batch and warehouse org match', async () => {
    const otherBranch = { ...actor, branchId: 'a-two' }
    const owner = { ...actor, branchId: null }
    expect(await call('get_product_stock', { product_id: 'foreign-private' }, otherBranch)).toMatchObject({ ok: true, data: { total_batches: 0, batches: [] } })
    expect(await call('get_product_stock', { product_id: 'foreign-private' }, owner)).toMatchObject({ ok: true, data: { total_batches: 0, batches: [] } })
    expect(await call('get_product_stock', { product_id: 'corrupt-only' }, owner)).toMatchObject({ ok: true, data: { total_batches: 0, batches: [] } })
    expect(await call('get_product_stock', { product_id: 'shared-stock' }, otherBranch)).toMatchObject({ ok: true, data: { total_batches: 1 } })
    expect(await call('get_product_stock', { product_id: 'central-stock' }, owner)).toMatchObject({ ok: true, data: { total_batches: 1 } })
    expect(await call('get_product_stock', { product_id: 'central-stock' }, otherBranch)).toMatchObject({ ok: true, data: { total_batches: 0 } })
  })
  it('returns explicit partial expiry results and excludes expired batches', async () => {
    expect(await call('list_expiring_soon', { days: 60 }))
      .toMatchObject({ ok: true, data: { total_batches: 1200, returned_count: 50, truncated: true } })
  })
})

