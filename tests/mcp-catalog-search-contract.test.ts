import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({ from: vi.fn(), select: vi.fn(), eq: vi.fn(), or: vi.fn(), in: vi.fn(), limit: vi.fn(), aliases: vi.fn() }))
vi.mock('@lovable.dev/mcp-js', () => ({ defineTool: (definition: unknown) => definition }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ from: db.from }) }))
vi.mock('@/integrations/supabase/public-config', () => ({
  getPublicSupabaseConfig: () => ({ url: 'https://synthetic.invalid', publishableKey: 'synthetic-test' }),
}))
vi.mock('@/lib/ai/catalog-reference-discovery', async (load) => {
  const original = await load<typeof import('@/lib/ai/catalog-reference-discovery')>()
  return { ...original, findReferenceAliases: db.aliases }
})
import searchCatalog from '@/lib/mcp/tools/search-catalog'

type Response = { isError?: boolean; structuredContent?: { results: unknown[]; nameCandidates: Array<{ status: string; clinicalVerified: boolean }> } }
const search = (searchCatalog as unknown as {
  handler: (input: { query: string; limit?: number }, ctx: { isAuthenticated: () => boolean; getToken: () => string }) => Promise<Response>
}).handler
const ctx = { isAuthenticated: () => true, getToken: () => 'synthetic-token' }
const row = { id: 'synthetic-id', name_ar: 'دواء اختبار', name_en: 'Synthetic medicine', barcode: null, generic_name: 'Synthetic ingredient', active_ingredients: [], requires_prescription: true }

describe('MCP catalog query contract', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    db.from.mockReturnValue(db)
    db.select.mockReturnValue(db)
    db.eq.mockReturnValue(db)
    db.or.mockReturnValue(db)
    db.in.mockReturnValue(db)
    db.aliases.mockReturnValue([])
    db.limit.mockResolvedValue({ data: [row], error: null })
  })
  it('searches the real text columns and selects the actual ingredient fields', async () => {
    const result = await search({ query: 'Synthetic' }, ctx)
    expect(result.isError).not.toBe(true)
    expect(db.from).toHaveBeenCalledWith('catalog_products')
    expect(db.select).toHaveBeenCalledWith('id, name_ar, name_en, barcode, generic_name, active_ingredients, requires_prescription')
    expect(db.or).toHaveBeenCalledWith('name_ar.ilike.%Synthetic%,name_en.ilike.%Synthetic%,barcode.ilike.%Synthetic%,generic_name.ilike.%Synthetic%')
    expect(result.structuredContent?.results).toEqual([row])
  })
  it('excludes unpublished or unapproved products even when RLS allows the caller to read them', async () => {
    await search({ query: 'test' }, ctx)
    expect(db.eq).toHaveBeenCalledWith('status', 'approved')
    expect(db.eq).toHaveBeenCalledWith('is_public', true)
  })
  it('rejects unauthenticated requests before reaching the database', async () => {
    expect((await search({ query: 'test' }, { ...ctx, isAuthenticated: () => false })).isError).toBe(true)
    expect(db.from).not.toHaveBeenCalled()
  })
  it('rejects empty filter expressions', async () => {
    expect((await search({ query: '(),%' }, ctx)).isError).toBe(true)
    expect(db.from).not.toHaveBeenCalled()
  })
  it('normalizes Arabic digits for agent discovery without inventing a product or a clinical answer', async () => {
    await search({ query: 'بروفينال ٤٠٠' }, ctx)
    const call = String(db.or.mock.calls[0]?.[0] ?? '')
    expect(call).toContain('name_ar.ilike.%بروفينال ٤٠٠%')
    expect(call).toContain('name_ar.ilike.%بروفينال 400%')
    expect(call).not.toContain('200')
  })
  it('joins registry-name candidates through approval and visibility filters without promoting them to clinical results', async () => {
    const hinted = { ...row, id: '10000000-0000-4000-a000-000000000000', name_ar: 'دواء مرشح', name_en: 'Candidate Brand' }
    db.aliases.mockReturnValue([{ productId: hinted.id, catalogArabic: hinted.name_ar, catalogEnglish: hinted.name_en, referenceTitle: 'Registry Brand' }])
    db.limit.mockResolvedValueOnce({ data: [], error: null }).mockResolvedValueOnce({ data: [hinted], error: null })
    const result = await search({ query: 'Registry Brand' }, ctx)
    expect(db.eq).toHaveBeenCalledWith('status', 'approved')
    expect(db.eq).toHaveBeenCalledWith('is_public', true)
    expect(db.in).toHaveBeenCalledWith('id', [hinted.id])
    expect(result.structuredContent?.results).toEqual([])
    expect(result.structuredContent?.nameCandidates[0]).toMatchObject({ status: 'discovery_only', clinicalVerified: false })
  })
})
