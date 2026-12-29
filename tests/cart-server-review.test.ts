import { createClient } from '@supabase/supabase-js'
import { afterAll, describe, expect, it, vi } from 'vitest'

const blocked = vi.hoisted(() => {
  const fetch = vi.fn(async () => { throw Error('CART_FIXTURE_NETWORK_DENIED') })
  vi.stubGlobal('fetch', fetch)
  return fetch
})
type Request = { data: unknown; context: { userId: string; supabase: unknown } }
type Handler = (args: Request) => Promise<unknown>

// In the project Vite configuration the unsplit export is an SSR RPC caller.
// Use the actual split provider implementation and run its real input validator;
// substitute request/auth binding only, never the application handler.
vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    let validate = (raw: unknown) => raw
    const chain = {
      middleware: () => chain,
      validator: (fn: (raw: unknown) => unknown) => { validate = fn; return chain },
      handler: (rpcOrHandler: Handler, providerHandler?: Handler) => {
        const handler = providerHandler ?? rpcOrHandler
        const execute = async (args: Request) => handler({ ...args, data: validate(args.data) })
        return Object.assign(execute, { __executeServer: execute })
      },
    }
    return chain
  },
}))
vi.mock('@tanstack/react-start/server-rpc', () => ({
  createServerRpc: (_meta: unknown, execute: Handler) => execute,
}))
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }))
const provider = await vi.importActual<Record<string, unknown>>('../src/lib/cart.functions.ts?tss-serverfn-split')
function serverHandler(name: string): Handler {
  const fn = provider[name + '_createServerFn_handler'] ?? provider[name]
  if (typeof fn !== 'function') throw Error('Cart provider export missing: ' + name)
  return fn as Handler
}
const add = serverHandler('addToCart')
const qty = serverHandler('setCartQuantity')
const remove = serverHandler('removeFromCart')
const list = serverHandler('listCart')

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const ITEM = '33333333-3333-4333-8333-333333333333'
const eligible = { id: A, requires_prescription: false, status: 'approved', is_public: true }
const goodItem = { id: ITEM, user_id: B, product_id: A, quantity: 1 }
type Trace = { url: URL; method: string; body: Record<string, unknown> | null }
function fixture(product: unknown = eligible, item: unknown = goodItem, opts: {
  productError?: boolean; cartError?: boolean; receipt?: unknown; insertReceipt?: unknown
} = {}) {
  const trace: Trace[] = []
  // SDK serializes requests exactly as it would for PostgREST, but no request
  // leaves the test process; even an unexpected origin or path throws locally.
  const fetch: typeof globalThis.fetch = async (req, init) => {
    const url = new URL(typeof req === 'string' || req instanceof URL ? req : req.url)
    const method = init?.method ?? 'GET'
    if (url.origin !== 'https://cart-review.synthetic.invalid') throw Error('Unexpected synthetic origin')
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null
    trace.push({ url, method, body })
    if (url.pathname === '/rest/v1/catalog_products' && method === 'GET') {
      if (opts.productError) return Response.json({ message: 'synthetic product read failed', code: '42501' }, { status: 403 })
      return Response.json(product ? [product] : [])
    }
    if (url.pathname === '/rest/v1/cart_items' && method === 'GET') {
      if (opts.cartError) return Response.json({ message: 'synthetic cart read failed', code: '42501' }, { status: 403 })
      return Response.json(item ? [item] : [])
    }
    if (url.pathname === '/rest/v1/cart_items' && method === 'PATCH') {
      const receipt = opts.receipt === undefined ? { ...goodItem, quantity: body?.quantity } : opts.receipt
      return Response.json(receipt === null ? [] : [receipt])
    }
    if (url.pathname === '/rest/v1/cart_items' && method === 'POST') {
      return Response.json(opts.insertReceipt === undefined ? { ...goodItem, quantity: body?.quantity } : opts.insertReceipt)
    }
    if (url.pathname === '/rest/v1/cart_items' && method === 'DELETE') return new Response(null, { status: 204 })
    throw Error('Unexpected synthetic endpoint: ' + method + ' ' + url.pathname)
  }
  const supabase = createClient('https://cart-review.synthetic.invalid', 'synthetic-only-key', {
    global: { fetch }, auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  return { context: { supabase, userId: B }, trace, writes: () => trace.filter(x => x.method !== 'GET') }
}
function expectScopedCas(w: Trace, quantity: number) {
  expect(w.method).toBe('PATCH')
  for (const [field, value] of Object.entries({ id: ITEM, user_id: B, product_id: A, quantity: 1 })) {
    expect(w.url.searchParams.get(field), field).toBe('eq.' + value)
  }
  expect(w.body).toEqual({ quantity })
  expect(w.url.searchParams.get('select')).toBe('id,user_id,product_id,quantity')
}
afterAll(() => { expect(blocked).not.toHaveBeenCalled(); vi.unstubAllGlobals() })

describe('authenticated cart actual provider + synthetic SDK transport', () => {
  it.each([null, { ...eligible, id: B }, { ...eligible, requires_prescription: true },
    { ...eligible, requires_prescription: null }, { ...eligible, requires_prescription: 'false' },
    { ...eligible, is_public: null }, { ...eligible, status: 'draft' }, { ...eligible, is_public: false },
  ])('denies uncertain product without writes %j', async product => {
    const a = fixture(product)
    await expect(add({ data: { productId: A, quantity: 1 }, context: a.context })).rejects.toThrow(product ? 'مراجعة الصيدلي' : 'غير موجود')
    expect(a.trace.some(x => x.url.pathname.endsWith('/catalog_products'))).toBe(true)
    expect(a.writes()).toEqual([])
    const b = fixture(product)
    await expect(qty({ data: { itemId: ITEM, quantity: 2 }, context: b.context })).rejects.toThrow('مراجعة الصيدلي')
    expect(b.trace.some(x => x.url.pathname.endsWith('/catalog_products'))).toBe(true)
    expect(b.writes()).toEqual([])
  })
  it('allows valid exact false quantity change, denies mismatched item, and preserves removal and insertion', async () => {
    const a = fixture()
    await expect(qty({ data: { itemId: ITEM, quantity: 2 }, context: a.context })).resolves.toEqual({ ok: true })
    expect(a.writes()).toHaveLength(1)
    expectScopedCas(a.writes()[0], 2)
    const b = fixture(eligible, { ...goodItem, id: B })
    await expect(qty({ data: { itemId: ITEM, quantity: 2 }, context: b.context })).rejects.toThrow('تعذّر التحقق')
    expect(b.writes()).toEqual([])
    const c = fixture(null)
    await expect(remove({ data: { itemId: ITEM }, context: c.context })).resolves.toEqual({ ok: true })
    expect(c.writes().map(x => x.method)).toEqual(['DELETE'])
    expect(c.writes()[0].url.searchParams.get('user_id')).toBe('eq.' + B)
    const d = fixture(eligible, null)
    await expect(add({ data: { productId: A, quantity: 1 }, context: d.context })).resolves.toMatchObject({ ok: true, itemId: ITEM, quantity: 1 })
    expect(d.writes().map(x => x.method)).toEqual(['POST'])
    expect(d.writes()[0].body).toEqual({ user_id: B, product_id: A, quantity: 1 })
  })
  it('increment validates returned row and exact scoped CAS filters; conflicts fail closed', async () => {
    const a = fixture()
    await expect(add({ data: { productId: A, quantity: 1 }, context: a.context })).resolves.toMatchObject({ ok: true, quantity: 2 })
    expect(a.writes()).toHaveLength(1)
    expectScopedCas(a.writes()[0], 2)
    for (const item of [{ ...goodItem, user_id: A }, { ...goodItem, product_id: B }, { ...goodItem, quantity: NaN }, { ...goodItem, quantity: 0 }]) {
      const x = fixture(eligible, item)
      await expect(add({ data: { productId: A, quantity: 1 }, context: x.context })).rejects.toThrow('تعذّر التحقق')
      expect(x.writes()).toEqual([])
    }
    for (const receipt of [null, { ...goodItem, user_id: A, quantity: 2 }, goodItem]) {
      const x = fixture(eligible, goodItem, { receipt })
      await expect(add({ data: { productId: A, quantity: 1 }, context: x.context })).rejects.toThrow('تعذّر تأكيد')
      expect(x.writes()).toHaveLength(1)
      expectScopedCas(x.writes()[0], 2)
    }
  })
  it('denies failed product and own-cart reads without writes', async () => {
    const a = fixture(eligible, goodItem, { productError: true })
    await expect(add({ data: { productId: A, quantity: 1 }, context: a.context })).rejects.toThrow('synthetic product read failed')
    expect(a.writes()).toEqual([])
    const b = fixture(eligible, goodItem, { cartError: true })
    await expect(add({ data: { productId: A, quantity: 1 }, context: b.context })).rejects.toThrow('synthetic cart read failed')
    expect(b.writes()).toEqual([])
  })
  it('actual input validators prevent malformed identifiers/quantity before every SDK request; own list is scoped', async () => {
    const a = fixture()
    await expect(add({ data: { productId: 'invalid', quantity: 1 }, context: a.context })).rejects.toThrow()
    await expect(qty({ data: { itemId: ITEM, quantity: 100 }, context: a.context })).rejects.toThrow()
    await expect(remove({ data: { itemId: 'invalid' }, context: a.context })).rejects.toThrow()
    expect(a.trace).toEqual([])
    await expect(list({ data: undefined, context: a.context })).resolves.toEqual([goodItem])
    expect(a.trace).toHaveLength(1)
    expect(a.trace[0].url.searchParams.get('user_id')).toBe('eq.' + B)
  })
  it('treats wrong insert and quantity update receipts as unconfirmed', async () => {
    const a = fixture(eligible, null, { insertReceipt: { ...goodItem, user_id: A } })
    await expect(add({ data: { productId: A, quantity: 1 }, context: a.context })).rejects.toThrow('تعذّر تأكيد')
    expect(a.writes().map(x => x.method)).toEqual(['POST'])
    const b = fixture(eligible, goodItem, { receipt: null })
    await expect(qty({ data: { itemId: ITEM, quantity: 2 }, context: b.context })).rejects.toThrow('تعذّر تأكيد')
    expect(b.writes()).toHaveLength(1)
    expectScopedCas(b.writes()[0], 2)
  })
})
