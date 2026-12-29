import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/integrations/supabase/types'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fx = vi.hoisted(() => {
  const deny = vi.fn(async () => { throw Error('SYNTHETIC_OUTBOUND_DENIED') })
  vi.stubGlobal('fetch', deny)
  return { deny, credential: vi.fn(), createAdmin: vi.fn(), legacy: vi.fn(() => { throw Error('Legacy admin adapter forbidden') }) }
})
vi.mock('@tanstack/react-start/server', () => ({
  getRequest: () => ({ headers: new Headers() }),
  getRequestHeader: () => undefined,
}))
vi.mock('@/lib/backend/admin.server', () => ({
  getMatchingServerCredential: fx.credential,
  createSelectedAdminClient: fx.createAdmin,
  supabaseAdmin: { from: fx.legacy, rpc: fx.legacy },
}))
vi.mock('@/integrations/supabase/client.server', () => ({
  getMatchingServerCredential: fx.credential,
  createSelectedAdminClient: fx.createAdmin,
  supabaseAdmin: { from: fx.legacy, rpc: fx.legacy },
}))

const { readStaffDescriptionForReview: read } = await import('../src/lib/catalog-staff-description-review.server')
const productId = '11111111-1111-4111-8111-111111111111'
const orgId = '22222222-2222-4222-8222-222222222222'
const actorId = '33333333-3333-4333-8333-333333333333'
const otherId = '44444444-4444-4444-8444-444444444444'
const rawAr = 'SYNTHETIC_PRIVATE_AR_DESCRIPTION'
const rawEn = 'SYNTHETIC_PRIVATE_EN_DESCRIPTION'
const errorMarker = 'SYNTHETIC_PRIVATE_ERROR_BODY'
const userToken = 'synthetic.caller.token'
const adminKey = 'synthetic-admin-only'
const receipt = { product_id: productId, organization_id: orgId, description_ar: rawAr, description_en: rawEn }

type Trace = { principal: 'caller' | 'admin'; path: string; method: string; url: URL; body?: unknown }
const trace: Trace[] = []
let auth: Record<string, unknown>
let authFail: boolean
let membership: Record<string, unknown> | null
let roleRows: unknown[]
let memberFail: boolean
let rolesFail: boolean
let rpcPayload: unknown
let rpcStatus: number
let rpcThrow: boolean
function address(input: URL | RequestInfo) {
  return new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
}
const callerTransport: typeof fetch = async (input, init) => {
  const url = address(input)
  if (url.origin !== 'https://caller.synthetic.invalid') throw Error('Synthetic caller origin mismatch')
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
  if (headers.get('Authorization') !== 'Bearer ' + userToken) throw Error('Caller bearer binding missing')
  const method = init?.method ?? (input instanceof Request ? input.method : 'GET')
  trace.push({ principal: 'caller', path: url.pathname, method, url })
  if (method !== 'GET') throw Error('Synthetic caller writes forbidden')
  if (url.pathname.endsWith('/auth/v1/user')) {
    return authFail ? Response.json({ message: errorMarker, code: 'unexpected_failure' }, { status: 500 }) : Response.json(auth)
  }
  if (url.pathname.endsWith('/organization_members')) {
    return memberFail ? Response.json({ message: errorMarker, code: '42501' }, { status: 403 }) : Response.json(membership ? [membership] : [])
  }
  if (url.pathname.endsWith('/user_roles')) {
    return rolesFail ? Response.json({ message: errorMarker, code: '42501' }, { status: 403 }) : Response.json(roleRows)
  }
  throw Error('Unexpected synthetic caller path')
}
const adminTransport: typeof fetch = async (input, init) => {
  const url = address(input)
  const method = init?.method ?? (input instanceof Request ? input.method : 'GET')
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
  if (url.origin !== 'https://admin.synthetic.invalid' || headers.get('apikey') !== adminKey ||
      url.pathname !== '/rest/v1/rpc/catalog_staff_description_review_v1' || method !== 'POST') {
    throw Error('Unexpected synthetic admin path')
  }
  const body = JSON.parse(String(init?.body))
  trace.push({ principal: 'admin', path: url.pathname, method, url, body })
  if (rpcThrow) throw Error(errorMarker)
  return Response.json(rpcPayload, { status: rpcStatus })
}
function caller() {
  return createClient<Database>('https://caller.synthetic.invalid', 'synthetic-publishable', {
    global: { fetch: callerTransport, headers: { Authorization: 'Bearer ' + userToken } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
function selectedAdmin() {
  return createClient<Database>('https://admin.synthetic.invalid', adminKey, {
    global: { fetch: adminTransport },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
function readContext(id = actorId) { return { supabase: caller(), userId: id } }
const hold = { state: 'unavailable', reason: 'STAFF_DESCRIPTION_UNAVAILABLE' }
async function expectHold(input: unknown = productId, id = actorId) {
  const result = await read(readContext(id), input)
  expect(result).toEqual(hold)
  const serialized = JSON.stringify(result)
  for (const forbidden of [rawAr, rawEn, errorMarker]) expect(serialized).not.toContain(forbidden)
}
function adminRequests() { return trace.filter(x => x.principal === 'admin') }
beforeEach(() => {
  vi.clearAllMocks()
  trace.length = 0
  auth = { id: actorId, is_anonymous: false, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '2026-01-01' }
  authFail = false
  membership = { organization_id: orgId, role: 'owner', branch_scope: [] }
  memberFail = false; rolesFail = false; roleRows = []
  rpcPayload = [receipt]; rpcStatus = 200; rpcThrow = false
  fx.credential.mockReturnValue(adminKey)
  fx.createAdmin.mockImplementation(selectedAdmin)
})
afterEach(() => {
  expect(fx.deny).not.toHaveBeenCalled()
  expect(fx.legacy).not.toHaveBeenCalled()
  expect(trace.every(x => x.principal === 'caller' ? x.method === 'GET' : x.path === '/rest/v1/rpc/catalog_staff_description_review_v1')).toBe(true)
})
afterAll(() => vi.unstubAllGlobals())

describe('review-only staff descriptions: actual SDK, existing actor helper, synthetic transport', () => {
  it.each(['owner','admin','manager','pharmacist'])('reads scoped receipt after fresh auth and app permission: %s', async role => {
    membership!.role = role
    const result = await read(readContext(), productId)
    expect(result).toEqual({ state: 'available', receipt })
    expect(trace[0].path).toBe('/auth/v1/user')
    const memberRequest = trace.find(x => x.path.endsWith('/organization_members'))
    expect(memberRequest?.url.searchParams.get('user_id')).toBe('eq.' + actorId)
    expect(memberRequest?.url.searchParams.get('status')).toBe('eq.active')
    expect(memberRequest?.url.searchParams.get('order')).toBe('created_at.asc')
    expect(memberRequest?.url.searchParams.get('limit')).toBe('1')
    expect(adminRequests().map(x => x.body)).toEqual([{ _actor_id: actorId, _selected_org: orgId, _product_id: productId }])
    expect(fx.createAdmin).toHaveBeenCalledExactlyOnceWith(adminKey, 5000)
  })
  it('preserves nullable raw columns without manufacturing text', async () => {
    rpcPayload = [{ ...receipt, description_ar: null, description_en: null }]
    expect(await read(readContext(), productId)).toEqual({ state: 'available', receipt: { ...receipt, description_ar: null, description_en: null } })
  })
  it.each([
    { id: otherId, is_anonymous: false },
    { id: actorId, is_anonymous: true },
    { id: actorId, is_anonymous: undefined },
    { id: actorId, is_anonymous: 'false' },
  ])('rejects subject/anonymous/malformed fresh identity %j before membership or admin', async patch => {
    auth = { ...auth, ...patch }
    await expectHold()
    expect(trace.map(x => x.path)).toEqual(['/auth/v1/user'])
    expect(fx.credential).not.toHaveBeenCalled()
  })
  it('rejects auth failure without disclosing SDK error or reading memberships', async () => {
    authFail = true; await expectHold()
    expect(trace.map(x => x.path)).toEqual(['/auth/v1/user'])
    expect(fx.credential).not.toHaveBeenCalled()
  })
  it.each(['staff','viewer','employee','doctor','customer','supplier_user','insurance_user','unknown'])('blocks non-intersection org role even with app global admin override: %s', async role => {
    membership!.role = role; roleRows = [{ role: 'admin' }]
    await expectHold(); expect(adminRequests()).toHaveLength(0); expect(fx.credential).not.toHaveBeenCalled()
  })
  it.each([null,undefined,[otherId],[otherId,orgId],[null],['bad']])('blocks malformed or branch-constrained actor: %j', async scope => {
    membership!.branch_scope = scope
    await expectHold(); expect(adminRequests()).toHaveLength(0)
  })
  it('blocks missing membership/invalid org/db read failures without privileged access', async () => {
    membership = null; await expectHold()
    membership = { organization_id: null, role: 'owner', branch_scope: [] }; await expectHold()
    membership = { organization_id: orgId, role: 'owner', branch_scope: [] }; memberFail = true; await expectHold()
    memberFail = false; rolesFail = true; await expectHold()
    expect(adminRequests()).toHaveLength(0); expect(fx.credential).not.toHaveBeenCalled()
  })
  it('does not accept actor or organization from public request input', async () => {
    await expectHold({ id: productId, organizationId: otherId, userId: otherId })
    await expectHold('invalid-id'); await expectHold(productId,'not-a-uuid')
    expect(trace).toHaveLength(0)
  })
  it('holds when matched backend credential absent; no admin query', async () => {
    fx.credential.mockReturnValue(undefined); await expectHold()
    expect(fx.createAdmin).not.toHaveBeenCalled(); expect(adminRequests()).toHaveLength(0)
  })
  it.each(['earliest-membership tie','membership revoked after actor resolution','role permission revoked','wrong product ownership'])('respects native contract empty-row denial for %s', async () => {
    // The existing actor helper selects earliest membership; the actual native
    // DB contract checks ties/revocation/ownership atomically; simulate its
    // independently tested zero-row receipt rather than fabricate app proof.
    rpcPayload = []; await expectHold(); expect(adminRequests()).toHaveLength(1)
  })
  it.each([
    null, {}, [receipt,receipt], [{ ...receipt, product_id: otherId }],
    [{ ...receipt, organization_id: otherId }], [{ ...receipt, description_ar: undefined }],
    [{ ...receipt, description_en: { nested: rawEn } }], [{ ...receipt, extra: rawAr }],
    [{ ...receipt, description_ar: [rawAr] }],
  ])('rejects malformed, duplicate or wrong-scope receipt %j', async payload => {
    rpcPayload = payload; await expectHold(); expect(adminRequests()).toHaveLength(1)
  })
  it('does not leak a rejected RPC error body or retry broader reads', async () => {
    rpcPayload = { message: errorMarker, details: rawAr }; rpcStatus = 403
    await expectHold(); expect(adminRequests()).toHaveLength(1)
    rpcThrow = true; await expectHold(); expect(adminRequests()).toHaveLength(2)
  })
  it('does not reuse prior raw receipt on subsequent authorization failure', async () => {
    const ctx = readContext()
    expect(await read(ctx,productId)).toEqual({ state: 'available', receipt })
    rpcPayload = []
    expect(await read(ctx,productId)).toEqual(hold)
    expect(trace.filter(x => x.path.endsWith('/auth/v1/user'))).toHaveLength(2)
    expect(adminRequests()).toHaveLength(2)
    auth.is_anonymous = true
    expect(await read(ctx,productId)).toEqual(hold)
    expect(adminRequests()).toHaveLength(2)
  })
})
