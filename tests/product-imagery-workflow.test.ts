import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CatalogMediaContext } from '@/lib/catalog-media-service.server'

const mocks = vi.hoisted(() => ({
  actor: vi.fn(), permission: vi.fn(), upload: vi.fn(), record: vi.fn(), adminStorage: vi.fn(),
  deniedFetch: vi.fn(),
}))
vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    let validate = (raw: unknown): unknown => raw
    const chain = {
      middleware: () => chain,
      validator: (fn: typeof validate) => { validate = fn; return chain },
      handler: (stub: (args: unknown) => Promise<unknown>, original?: (args: { data: unknown; context: unknown }) => Promise<unknown>) => {
        const fn = original ?? stub
        const execute = (args: { data: unknown; context: unknown }) => fn({ ...args, data: validate(args.data) })
        return Object.assign(execute, { __executeServer: execute })
      },
    }
    return chain
  },
}))
vi.mock('@tanstack/react-start/server-rpc', () => ({ createServerRpc: (_meta: unknown, fn: unknown) => fn }))
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }))
vi.mock('@/lib/session.server', () => ({ getActorFromSupabase: mocks.actor, requirePermission: mocks.permission }))
vi.mock('@/lib/catalog-media-service.server', () => ({ uploadCatalogImage: mocks.upload }))
vi.mock('@/lib/ai/observability.server', () => ({ recordAiCall: mocks.record }))
vi.mock('@/lib/ai/error-classify', () => ({ classifyAiFailure: () => 'synthetic-failure' }))
vi.mock('@/integrations/supabase/client.server', () => ({
  supabaseAdmin: { get storage() { mocks.adminStorage(); throw new Error('Unexpected direct privileged storage') } },
}))

import { generateProductImages_createServerFn_handler as generateProductImages } from '@/lib/ai/product-imagery.functions?tss-serverfn-split'

const ownId = '11111111-1111-4111-8111-111111111111'
const otherId = '22222222-2222-4222-8222-222222222222'
const orgId = '33333333-3333-4333-8333-333333333333'
const actor = { userId: '44444444-4444-4444-8444-444444444444', organizationId: orgId, orgRole: 'owner', roles: [] }
let context: CatalogMediaContext
let deniedPermission: string | null
let uploadGrant: { data: unknown; error: unknown }
const run = generateProductImages as unknown as (args: { data: unknown; context: CatalogMediaContext }) => Promise<unknown>

beforeEach(() => {
  vi.resetAllMocks()
  deniedPermission = null
  uploadGrant = { data: true, error: null }
  mocks.actor.mockResolvedValue(actor)
  mocks.permission.mockImplementation((_actor, permission) => {
    if (permission === deniedPermission) throw new Error('synthetic permission denied')
  })
  mocks.deniedFetch.mockImplementation(() => { throw new Error('Unexpected paid provider call') })
  mocks.upload.mockImplementation(() => { throw new Error('Unexpected generated image upload') })
  vi.stubEnv('LOVABLE_API_KEY', 'synthetic-test-key')
  vi.stubGlobal('fetch', mocks.deniedFetch)

  // Any catalog query is unnecessary while generation is held. The fixture
  // intentionally throws instead of simulating a successful DB interaction.
  context = {
    userId: actor.userId,
    supabase: {
      from: vi.fn(() => { throw new Error('Unexpected catalog read or write') }),
      rpc: vi.fn(async () => uploadGrant),
    } as unknown as CatalogMediaContext['supabase'],
  }
})
afterEach(() => {
  try {
    expect(mocks.deniedFetch).not.toHaveBeenCalled()
    expect(mocks.upload).not.toHaveBeenCalled()
    expect(mocks.record).not.toHaveBeenCalled()
    expect(mocks.adminStorage).not.toHaveBeenCalled()
    expect(context.supabase.from).not.toHaveBeenCalled()
  } finally { vi.unstubAllGlobals(); vi.unstubAllEnvs() }
})

describe('paid AI imagery hold preserves the authenticated permission boundary', () => {
  it.each(['system.admin', 'catalog.write'])('requires %s before any paid or storage work', async (permission) => {
    deniedPermission = permission
    await expect(run({ data: {}, context })).rejects.toThrow('synthetic permission denied')
    expect(mocks.permission).toHaveBeenCalledWith(actor, permission)
    expect(context.supabase.rpc).not.toHaveBeenCalled()
  })

  it.each([{ data: false, error: null }, { data: null, error: { message: 'synthetic failure' } }])('requires database upload permission (%j)', async (grant) => {
    uploadGrant = grant
    await expect(run({ data: {}, context })).rejects.toThrow('صلاحية رفع')
    expect(mocks.actor).toHaveBeenCalledWith(context.supabase, context.userId)
    expect(mocks.permission).toHaveBeenCalledWith(actor, 'catalog.write')
    expect(context.supabase.rpc).toHaveBeenCalledExactlyOnceWith('has_org_permission', {
      _user_id: actor.userId, _org_id: orgId, _permission: 'catalog.media.upload',
    })
  })

  it.each([{}, { productIds: [ownId] }, { productIds: [otherId] }])('holds authorized generation even for explicit selection (%j)', async (data) => {
    await expect(run({ data, context })).rejects.toThrow('توليد صور المنتجات بالذكاء الاصطناعي متوقف مؤقتًا')
    expect(mocks.permission).toHaveBeenCalledWith(actor, 'system.admin')
    expect(mocks.permission).toHaveBeenCalledWith(actor, 'catalog.write')
    expect(context.supabase.rpc).toHaveBeenCalledExactlyOnceWith('has_org_permission', {
      _user_id: actor.userId, _org_id: orgId, _permission: 'catalog.media.upload',
    })
  })
})
