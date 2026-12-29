import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Actor } from '@/lib/session.server'

const fixture = vi.hoisted(() => ({
  adminFrom: vi.fn(() => { throw new Error('Unexpected private service-role read') }),
  deniedFetch: vi.fn(() => { throw new Error('Unexpected outbound request') }),
  publicDb: { from: vi.fn(), select: vi.fn(), eq: vi.fn(), or: vi.fn(), order: vi.fn(), limit: vi.fn() },
}))
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: fixture.adminFrom } }))
vi.mock('@/integrations/supabase/public-config', () => ({
  getPublicSupabaseConfig: () => ({ url: 'https://synthetic.invalid', publishableKey: 'public-fixture-key' }),
}))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => fixture.publicDb }))

import { getTool } from '@/lib/ai/tools.server'

const actor: Actor = {
  userId: '00000000-0000-4000-8000-000000000001',
  organizationId: '00000000-0000-4000-8000-000000000002',
  branchId: '00000000-0000-4000-8000-000000000003',
  orgRole: 'manager', roles: [], correlationId: 'synthetic', ip: null, userAgent: null,
}
const product = '00000000-0000-4000-8000-000000000004'
const HOLD = { ok: false, error: 'Private product and stock details unavailable pending verified scope' }

describe('direct private store query is held independently of the external kernel gate', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    fixture.adminFrom.mockImplementation(() => { throw new Error('Unexpected private service-role read') })
    fixture.deniedFetch.mockImplementation(() => { throw new Error('Unexpected outbound request') })
    vi.stubGlobal('fetch', fixture.deniedFetch)
    for (const method of Object.values(fixture.publicDb)) method.mockReturnValue(fixture.publicDb)
  })
  afterEach(() => {
    try {
      expect(fixture.adminFrom).not.toHaveBeenCalled()
      expect(fixture.deniedFetch).not.toHaveBeenCalled()
    } finally { vi.unstubAllGlobals() }
  })
  it.each([
    ['branch-scoped actor', actor],
    ['org-wide actor', { ...actor, branchId: null }],
    ['malformed organization', { ...actor, organizationId: 'invalid' }],
  ] as const)('refuses direct product details for %s before any service-role read', async (_label, caller) => {
    await expect(getTool('store_query')!.execute({ actor: caller }, { productId: product })).resolves.toEqual(HOLD)
    expect(fixture.publicDb.from).not.toHaveBeenCalled()
  })
  it('preserves the exact reviewed public identity projection without stock or price', async () => {
    const row = {
      id: product, name_ar: 'صنف اختباري', name_en: 'Fixture medicine', barcode: null,
      stock_balance: 99, price: 500, supplier_name_text: 'Private fixture',
    }
    fixture.publicDb.limit.mockResolvedValueOnce({ data: [row], error: null })
    const result = await getTool('search_products')!.execute({ actor }, { query: 'Fixture medicine', publicOnly: true })
    expect(fixture.publicDb.from).toHaveBeenCalledExactlyOnceWith('catalog_products')
    expect(fixture.publicDb.eq).toHaveBeenCalledWith('status', 'approved')
    expect(fixture.publicDb.eq).toHaveBeenCalledWith('is_public', true)
    expect(fixture.publicDb.select).toHaveBeenCalledExactlyOnceWith('id, name_ar, name_en, barcode')
    expect(result).toEqual({
      ok: true,
      data: {
        source: 'approved_public_catalog',
        clinicalVerified: false,
        matches: [{ id: product, name_ar: row.name_ar, name_en: row.name_en, guidePath: '/product/' + product + '#medication-guide' }],
        guidance: expect.stringContaining('الصيدلي'),
      },
    })
  })
  it('refuses a private supplier filter on explicit public search without any query', async () => {
    const result = await getTool('search_products')!.execute({ actor }, { query: 'Fixture medicine', publicOnly: true, supplier: 'Private' })
    expect(result.ok).toBe(false)
    expect(fixture.publicDb.from).not.toHaveBeenCalled()
  })
})
