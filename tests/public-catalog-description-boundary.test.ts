import { createClient } from '@supabase/supabase-js'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fx = vi.hoisted(() => {
  const deny = vi.fn(async () => { throw Error('SYNTHETIC_NETWORK_DENIED') })
  vi.stubGlobal('fetch', deny)
  return { deny, publicClient: vi.fn(), actor: vi.fn(), permission: vi.fn(), hasPermission: vi.fn(), adminFrom: vi.fn(), sign: vi.fn(), storageFrom: vi.fn(), configured: vi.fn(), auth: Symbol('synthetic auth') }
})
vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    let middleware: unknown[] = []
    let validate = (raw: unknown) => raw
    const builder = {
      middleware(chain: unknown[]) { middleware = chain; return builder },
      validator(fn: (raw: unknown) => unknown) { validate = fn; return builder },
      handler(rpc: (args: { data: unknown; context: unknown }) => unknown, serverHandler?: (args: { data: unknown; context: unknown }) => unknown) {
        const fn = serverHandler ?? rpc
        const execute = async (args: { data: unknown; context?: { userId?: string } }) => {
          if (middleware.includes(fx.auth) && !args.context?.userId) throw Error('Synthetic authentication required')
          return fn({ data: validate(args.data), context: args.context })
        }
        return Object.assign(execute, { __executeServer: execute })
      },
    }
    return builder
  },
}))
vi.mock('@tanstack/react-start/server-rpc', () => ({ createServerRpc: (_meta: unknown, fn: unknown) => fn }))
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: fx.auth }))
vi.mock('@/lib/supabase-public.server', () => ({ getPublicSupabase: fx.publicClient }))
vi.mock('@/lib/session.server', () => ({ getActorFromSupabase: fx.actor, requirePermission: fx.permission, hasPermission: fx.hasPermission }))
vi.mock('@/integrations/supabase/client.server', () => ({ isSupabaseAdminConfigured: fx.configured, supabaseAdmin: { from: fx.adminFrom, storage: { from: fx.storageFrom } } }))
vi.mock('@/lib/backend/admin.server', () => ({ isSupabaseAdminConfigured: fx.configured, supabaseAdmin: { from: fx.adminFrom, storage: { from: fx.storageFrom } } }))
const provider = await vi.importActual<Record<string, unknown>>('../src/lib/catalog.functions.ts?tss-serverfn-split')
type Handler = (args: { data: unknown; context?: unknown }) => Promise<unknown>
function handler(name: string): Handler {
  const fn = provider[name + '_createServerFn_handler'] ?? provider[name]
  if (typeof fn !== 'function') throw Error('Synthetic provider missing: ' + name)
  return fn as Handler
}
const list = handler('listProducts')
const detail = handler('getProduct')
const staff = handler('getAdminProductDetail')
const productId = '11111111-1111-4111-8111-111111111111'
const ownOrg = '22222222-2222-4222-8222-222222222222'
const otherOrg = '33333333-3333-4333-8333-333333333333'
const userId = '44444444-4444-4444-8444-444444444444'
const rawAr = 'نص علاجي اصطناعي غير معتمد SYNTHETIC_UNREVIEWED_AR'
const rawEn = 'SYNTHETIC_UNREVIEWED_EN medical claim fixture'
const row = {
  id: productId, organization_id: ownOrg, category_id: null, name_ar: 'صنف تجريبي', name_en: 'Synthetic pack',
  generic_name: 'recorded identity', brand: 'Synthetic brand', manufacturer: 'Synthetic maker',
  manufacturer_country: 'Synthetic origin', barcode: '1234567890123', active_ingredients: ['recorded identity'],
  dosage_form: 'recorded form', strength: 'recorded strength', description_ar: rawAr, description_en: rawEn,
  status: 'approved', is_public: true, requires_prescription: false, store_code: 'SYNTH', pack_unit: 'box',
  image_url: null, created_at: '2026-12-01', updated_at: '2026-12-01',
  metadata: { clinicalReview: true, unexpected: 'SYNTHETIC_PRIVATE_METADATA' },
}
type Receipt = { url: URL; method: string }
const observed: Receipt[] = []
let mode: 'public' | 'own' | 'shared' | 'hidden' | 'malformed' = 'public'
let productOverride: Record<string, unknown> = {}
const barcodeId = '55555555-5555-4555-8555-555555555555'
const wrongId = '66666666-6666-4666-8666-666666666666'
const barcodeRow = { id: barcodeId, product_id: productId, barcode: row.barcode, symbology: null, is_primary: true }
let barcodeRows: unknown[] = [barcodeRow]
const fixtureFetch: typeof fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
  if (url.origin !== 'https://synthetic.invalid') throw Error('Outbound rejected')
  const method = init?.method ?? (input instanceof Request ? input.method : 'GET')
  observed.push({ url, method })
  if (method !== 'GET') throw Error('Synthetic DB writes prohibited')
  if (url.pathname.endsWith('/catalog_barcodes')) return Response.json(barcodeRows)
  if (!url.pathname.endsWith('/catalog_products')) throw Error('Unexpected synthetic table')
  // Deliberately return an overbroad synthetic row even if select omitted
  // fields, to verify response projection instead of trusting the transport.
  let rows: object[] = [row]
  if (mode !== 'public') {
    const ownFilter = url.searchParams.get('organization_id')
    if (ownFilter) {
      rows = mode === 'own' ? [{ ...row, status: 'draft', is_public: false }] : mode === 'malformed' ? [{ ...row, organization_id: otherOrg }] : []
    } else {
      rows = mode === 'shared' ? [{ ...row, organization_id: otherOrg }] : mode === 'hidden' ? [{ ...row, organization_id: otherOrg, status: 'draft', is_public: false }] : []
    }
  }
  rows = rows.map(r => ({ ...r, ...productOverride }))
  return Response.json(rows, { headers: { 'content-range': '0-' + Math.max(0, rows.length - 1) + '/' + rows.length } })
}
const supabase = createClient('https://synthetic.invalid', 'synthetic-only', { global: { fetch: fixtureFetch }, auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
const context = { userId, supabase }
function productRequests() { return observed.filter(x => x.url.pathname.endsWith('/catalog_products')).map(x => x.url) }
const noCopy = (data: unknown) => {
  const text = JSON.stringify(data)
  expect(text).not.toContain(rawAr); expect(text).not.toContain(rawEn)
  expect(text).not.toContain('SYNTHETIC_PRIVATE_METADATA')
}
beforeEach(() => {
  vi.clearAllMocks()
  observed.length = 0
  mode = 'public'
  productOverride = {}
  barcodeRows = [barcodeRow]
  fx.publicClient.mockReturnValue(supabase)
  fx.actor.mockResolvedValue({ organizationId: ownOrg })
  fx.hasPermission.mockReturnValue(true)
  fx.configured.mockReturnValue(true)
  fx.adminFrom.mockImplementation((table: string) => {
    if (table !== 'catalog_product_media') throw Error('Synthetic admin DB access denied')
    const query = { select: () => query, in: () => query, eq: () => query, order: () => query, then: (resolve: (value: unknown) => unknown) => resolve({ data: [{ product_id: productId, storage_bucket: 'product-images', storage_path: productId + '/approved.png', kind: 'primary', status: 'approved' }], error: null }) }
    return query
  })
  fx.storageFrom.mockReturnValue({ createSignedUrl: fx.sign })
  fx.sign.mockResolvedValue({ data: { signedUrl: 'https://synthetic.invalid/signed-image' }, error: null })
})
afterEach(() => { expect(fx.deny).not.toHaveBeenCalled(); expect(observed.every(x => x.method === 'GET')).toBe(true) })
afterAll(() => vi.unstubAllGlobals())

describe('public catalog description boundary (actual SDK, synthetic transport)', () => {
  it('list selects identity, strips injected raw descriptions, retains search/public gates, page and image', async () => {
    const result = await list({ data: { search: 'Synthetic', page: 1, pageSize: 24, publicOnly: false } })
    expect(result).toMatchObject({ items: [{ id: productId, name_ar: row.name_ar, strength: row.strength, active_ingredients: row.active_ingredients, dosage_form: row.dosage_form, primary_image_url: 'https://synthetic.invalid/signed-image' }], total: 1, page: 1 })
    noCopy(result)
    const [request] = productRequests()
    expect(request.searchParams.get('select')).not.toContain('description_ar')
    expect(request.searchParams.get('select')).not.toContain('description_en')
    expect(request.searchParams.get('is_public')).toBe('eq.true')
    expect(request.searchParams.get('status')).toBe('eq.approved')
    expect(request.searchParams.get('or')).toContain('Synthetic')
    expect(fx.sign).toHaveBeenCalledExactlyOnceWith(productId + '/approved.png', 900)
  })
  it('detail DTO strips Arabic/English raw prose and leaves identity and barcodes for public SSR', async () => {
    const result = await detail({ data: { id: productId } })
    expect(result).toMatchObject({ product: { id: productId, name_en: row.name_en, manufacturer: row.manufacturer, requires_prescription: false }, barcodes: [{ barcode: row.barcode }] })
    noCopy(result)
    const [request] = productRequests()
    expect(request.searchParams.get('select')).not.toContain('description_ar')
    expect(request.searchParams.get('select')).not.toContain('description_en')
    expect(request.searchParams.get('id')).toBe('eq.' + productId)
    expect(request.searchParams.get('is_public')).toBe('eq.true')
    expect(request.searchParams.get('status')).toBe('eq.approved')
    expect(fx.adminFrom).not.toHaveBeenCalled()
  })
  it('retains raw Arabic/English prose for own-org authorized staff detail, including a draft', async () => {
    mode = 'own'
    const result = await staff({ data: { id: productId }, context })
    expect(result).toMatchObject({ product: { id: productId, organization_id: ownOrg, description_ar: rawAr, description_en: rawEn, status: 'draft' }, canManageImages: true })
    const requests = productRequests()
    expect(requests).toHaveLength(1)
    expect(requests[0].searchParams.get('organization_id')).toBe('eq.' + ownOrg)
    expect(requests[0].searchParams.get('select')).toContain('description_ar,description_en')
    expect(fx.permission).toHaveBeenCalledWith(expect.objectContaining({ organizationId: ownOrg }), 'catalog.read')
    expect(fx.adminFrom).not.toHaveBeenCalled()
  })
  it('shared other-org approved fallback does not select or expose raw text to staff', async () => {
    mode = 'shared'
    const result = await staff({ data: { id: productId }, context })
    expect(result).toMatchObject({ product: { id: productId, organization_id: otherOrg, description_ar: null, description_en: null }, canManageImages: false })
    noCopy(result)
    const requests = productRequests()
    expect(requests).toHaveLength(2)
    expect(requests[0].searchParams.get('organization_id')).toBe('eq.' + ownOrg)
    expect(requests[1].searchParams.get('select')).not.toContain('description_ar')
    expect(requests[1].searchParams.get('select')).not.toContain('description_en')
    expect(requests[1].searchParams.get('is_public')).toBe('eq.true')
    expect(requests[1].searchParams.get('status')).toBe('eq.approved')
  })
  it.each(['hidden', 'malformed'] as const)('does not expose out-of-scope row even if transport returns it: %s', async fixtureMode => {
    mode = fixtureMode
    await expect(staff({ data: { id: productId }, context })).resolves.toBeNull()
    expect(observed.every(x => x.url.pathname.endsWith('/catalog_products'))).toBe(true)
  })
  it.each([
    ['nested ingredients', { active_ingredients: [{ description_ar: rawAr }] }],
    ['mixed ingredients', { active_ingredients: ['recorded identity', { description_en: rawEn }] }],
    ['nested name', { name_ar: { description_ar: rawAr } }],
    ['nested optional image', { image_url: { description_en: rawEn } }],
    ['array brand', { brand: [rawAr] }],
    ['malformed id', { id: 'not-a-uuid' }],
    ['draft', { status: 'draft' }],
    ['not public', { is_public: false }],
    ['coercible public flag', { is_public: 'true' }],
    ['missing prescription flag', { requires_prescription: undefined }],
  ] as const)('rejects malformed or unpublished transport rows before list media or detail barcode reads: %s', async (_label, override) => {
    productOverride = override
    await expect(list({ data: {} })).resolves.toMatchObject({ unavailable: true, items: [], total: 0 })
    await expect(detail({ data: { id: productId } })).resolves.toBeNull()
    expect(fx.adminFrom).not.toHaveBeenCalled()
    expect(fx.sign).not.toHaveBeenCalled()
    expect(observed.every(x => x.url.pathname.endsWith('/catalog_products'))).toBe(true)
  })
  it.each(['recorded identity', ['recorded identity'], [], null])('preserves recognized ingredient representation %j', async ingredients => {
    productOverride = { active_ingredients: ingredients }
    await expect(detail({ data: { id: productId } })).resolves.toMatchObject({ product: { active_ingredients: ingredients } })
  })
  it('rejects same-shaped wrong product id on public detail before barcode query', async () => {
    productOverride = { id: wrongId }
    await expect(detail({ data: { id: productId } })).resolves.toBeNull()
    expect(observed).toHaveLength(1)
  })
  it.each(['own', 'shared'] as const)('checks exact staff detail identity before reading barcodes: %s', async fixtureMode => {
    mode = fixtureMode
    productOverride = { id: wrongId }
    await expect(staff({ data: { id: productId }, context })).resolves.toBeNull()
    expect(observed.every(x => x.url.pathname.endsWith('/catalog_products'))).toBe(true)
  })
  it.each(['own', 'shared'] as const)('rejects nested staff identity before barcodes: %s', async fixtureMode => {
    mode = fixtureMode
    productOverride = { active_ingredients: { description_ar: rawAr } }
    await expect(staff({ data: { id: productId }, context })).resolves.toBeNull()
    expect(observed.every(x => x.url.pathname.endsWith('/catalog_products'))).toBe(true)
  })
  it('projects exact barcode fields only and rejects nested or unrelated barcodes', async () => {
    barcodeRows = [
      { ...barcodeRow, description_ar: rawAr, private: { description_en: rawEn } },
      { ...barcodeRow, product_id: wrongId, barcode: 'UNRELATED_BARCODE' },
      { ...barcodeRow, barcode: { description_ar: rawAr } },
      { ...barcodeRow, symbology: [rawEn] },
      { ...barcodeRow, is_primary: 'true' },
      { ...barcodeRow, id: 'malformed' },
    ]
    const result = await detail({ data: { id: productId } })
    expect(result).toMatchObject({ barcodes: [barcodeRow] })
    noCopy(result)
    expect(JSON.stringify(result)).not.toContain('UNRELATED_BARCODE')
    mode = 'own'
    expect((await staff({ data: { id: productId }, context }) as { barcodes: unknown }).barcodes).toEqual([barcodeRow])
  })
  it('rejects malformed own-org raw prose instead of returning an object', async () => {
    mode = 'own'
    productOverride = { description_ar: { description_en: rawEn } }
    await expect(staff({ data: { id: productId }, context })).resolves.toBeNull()
  })
  it('denied staff permission and missing authentication never read any rows', async () => {
    fx.permission.mockImplementationOnce(() => { throw Error('Synthetic permission denied') })
    await expect(staff({ data: { id: productId }, context })).rejects.toThrow('Synthetic permission denied')
    await expect(staff({ data: { id: productId } })).rejects.toThrow('Synthetic authentication required')
    expect(observed).toHaveLength(0)
  })
})
