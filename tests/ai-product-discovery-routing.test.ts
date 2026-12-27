import { beforeEach, describe, expect, it, vi } from 'vitest'
const db = vi.hoisted(() => ({ from: vi.fn(), select: vi.fn(), eq: vi.fn(), or: vi.fn(), order: vi.fn(), limit: vi.fn() }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => db }))
vi.mock('@/integrations/supabase/public-config', () => ({
  getPublicSupabaseConfig: () => ({ url: 'https://synthetic.invalid', publishableKey: 'public-test-key' }),
}))
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: db }))
import { getTool } from '@/lib/ai/tools.server'
import { validateToolInput } from '@/lib/ai/runtime/tool-registry.server'
import type { Actor } from '@/lib/session.server'

const actor = { organizationId: 'test-org', roles: [], orgRole: 'pharmacist', branchId: null } as Actor
const row = { id: 'c63978eb-0d07-431b-8181-140d55c2c817', name_ar: 'بروفينال 400 مجم -اقراص', name_en: 'Profinal 400 mg', barcode: null }
const execute = (input: Record<string, unknown>) => getTool('search_products')!.execute({actor}, validateToolInput('search_products', input))

describe('in-app agent public product lookup', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    for (const fn of [db.from, db.select, db.eq, db.or, db.order, db.limit]) fn.mockReturnValue(db)
  })
  it('routes an Arabic numeral query to approved public cards with a pharmacist-guide link only', async () => {
    db.limit.mockResolvedValueOnce({ data: [row], error: null })
    const result = await execute({ query: 'بروفينال ٤٠٠', publicOnly: true })
    expect(db.from).toHaveBeenCalledExactlyOnceWith('catalog_products')
    expect(db.eq).toHaveBeenCalledWith('status', 'approved')
    expect(db.eq).toHaveBeenCalledWith('is_public', true)
    expect(db.or.mock.calls[0]?.[0]).toContain('name_ar.ilike.%بروفينال 400%')
    expect(result.data).toEqual({
      source: 'approved_public_catalog', clinicalVerified: false,
      matches: [{ id: row.id, name_ar: row.name_ar, name_en: row.name_en, guidePath: '/product/' + row.id + '#medication-guide' }],
      guidance: expect.stringContaining('الصيدلي'),
    })
  })
  it.each(['2.5', '٢.٥', '٢٫٥'])('preserves decimal strength %s without matching 25, 5, or 2.55', async (strength) => {
    const fixture = [row, ...['2.5', '٢.٥', '٢٫٥', '25', '5', '2.55', '12.5'].map((label) => ({
      ...row, id: label, name_ar: 'صنف اختبار ' + label, name_en: null,
    }))]
    db.limit.mockResolvedValueOnce({ data: fixture, error: null })
    const result = await execute({ query: 'صنف اختبار ' + strength, publicOnly: true })
    const filters = db.or.mock.calls[0]?.[0] as string
    for (const label of ['2.5', '٢.٥', '٢٫٥']) {
      expect(filters).toContain('name_ar.ilike."%صنف اختبار ' + label + '%"')
    }
    expect(filters).not.toContain('%صنف اختبار 2 5%')
    expect(filters).not.toContain('%صنف اختبار 25%')
    expect(result.data).toMatchObject({
      clinicalVerified: false, matches: ['2.5', '٢.٥', '٢٫٥'].map((id) => ({ id })),
    })
  })
  it('keeps explicit XP qualification in the database expression', async () => {
    db.limit.mockResolvedValueOnce({ data: [], error: null })
    await execute({ query: 'Profinal XP 400', publicOnly: true })
    expect(db.or.mock.calls[0]?.[0]).toContain('name_en.ilike.%Profinal XP 400%')
    expect(db.or.mock.calls[0]?.[0]).not.toContain('%Profinal 400%')
  })
  it('does not broaden organization inventory search', async () => {
    db.or.mockResolvedValueOnce({ data: [], error: null })
    await execute({ query: 'Profinal' })
    expect(db.from).toHaveBeenCalledExactlyOnceWith('store_products')
    expect(db.eq).toHaveBeenCalledWith('organization_id', 'test-org')
    expect(db.select.mock.calls[0]?.[0]).not.toContain('stock_balance')
    expect(() => validateToolInput('search_products', { publicOnly: true, supplier: 'invalid' })).toThrow()
  })
  it('rejects inventory search for a customer without accessing the private view', async () => {
    const result = await getTool('search_products')!.execute({ actor: { ...actor, orgRole: 'customer' } }, { query: 'Profinal' })
    expect(result.ok).toBe(false)
    expect(db.from).not.toHaveBeenCalled()
  })
})

