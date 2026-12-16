import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({ from: vi.fn(), select: vi.fn(), eq: vi.fn(), or: vi.fn(), limit: vi.fn() }))
vi.mock('@lovable.dev/mcp-js', () => ({ defineTool: (definition: unknown) => definition }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ from: db.from }) }))
vi.mock('@/integrations/supabase/public-config', () => ({
  getPublicSupabaseConfig: () => ({ url: 'https://synthetic.invalid', publishableKey: 'synthetic-test' }),
}))
import searchCatalog from '@/lib/mcp/tools/search-catalog'

type Response = { isError?: boolean; structuredContent?: { results: unknown[] } }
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
})
