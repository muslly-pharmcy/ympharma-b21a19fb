import { readFileSync } from 'node:fs'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
const fx = vi.hoisted(() => {
  const deny = vi.fn(async () => { throw Error('SYNTHETIC_NETWORK_DENIED') })
  vi.stubGlobal('fetch', deny)
  return { deny, adminFrom: vi.fn(), storage: vi.fn(), signedUpload: vi.fn(), callerFrom: vi.fn(), permission: vi.fn(), members: vi.fn(), actor: vi.fn(), auth: Symbol('synthetic auth') }
})
// Local adapter runs exact handlers and validators; checks middleware attachment,
// not a claim of live authentication. Both admin clients and fetch deny egress.
vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    let middleware: unknown[] = []
    let validate = (raw: unknown) => raw
    const builder = {
      middleware(value: unknown[]) { middleware = value; return builder },
      validator(fn: (raw: unknown) => unknown) { validate = fn; return builder },
      handler(rpc: (args: { data: unknown; context: unknown }) => unknown, serverHandler?: (args: { data: unknown; context: unknown }) => unknown) {
        const fn = serverHandler ?? rpc
        const execute = async (args: { data: unknown; context?: { userId?: string } }) => {
          if (!middleware.includes(fx.auth) || !args.context?.userId) throw Error('synthetic auth required')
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
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: fx.adminFrom, storage: { from: fx.storage } } }))
vi.mock('@/lib/backend/admin.server', () => ({ supabaseAdmin: { from: fx.adminFrom, storage: { from: fx.storage } } }))
vi.mock('@/lib/session.server', () => ({ getActorFromSupabase: fx.actor }))
import { callVision, type VisionCallInput } from '../src/lib/ai/vision.server'
import { ProviderAdmissionRequired } from '../src/lib/ai/runtime/provider-admission-hold'
const userId = '11111111-1111-4111-8111-111111111111'
const otherId = '22222222-2222-4222-8222-222222222222'
const organizationId = '33333333-3333-4333-8333-333333333333'
const storagePath = userId + '/synthetic-private-invoice.png'
const caller = { userId, supabase: { from: fx.callerFrom, rpc: fx.permission } }
type Handler = (args: { data: unknown; context?: typeof caller }) => Promise<unknown>
// The actual repo Vite compiler exports provider handlers through this query.
const provider = await vi.importActual<Record<string, unknown>>('../src/lib/vision.functions.ts?tss-serverfn-split')
function serverProvider(name: string): Handler {
  const fn = provider[name + '_createServerFn_handler'] ?? provider[name]
  if (typeof fn !== 'function') throw Error('Missing synthetic provider handler: ' + name)
  return fn as Handler
}
const rx = serverProvider('analyzePrescriptionImage')
const invoice = serverProvider('analyzeInvoiceImage')
const upload = serverProvider('createVisionUploadUrl')
const expected = { ok: false, code: 'provider_admission_required', error: new ProviderAdmissionRequired().message }
beforeEach(() => {
  vi.clearAllMocks()
  fx.adminFrom.mockImplementation(() => { throw Error('synthetic analysis write denied') })
  fx.storage.mockImplementation(() => { throw Error('synthetic private storage read denied') })
  fx.actor.mockResolvedValue({ organizationId })
  fx.members.mockResolvedValue({ data: [{ organization_id: organizationId, role: 'owner' }], error: null })
  fx.callerFrom.mockImplementation((table: string) => {
    if (table !== 'organization_members') throw Error('synthetic private data read denied')
    return { select: () => ({ eq: () => ({ eq: () => ({ limit: fx.members }) }) }) }
  })
  fx.permission.mockResolvedValue({ data: true, error: null })
})
afterEach(() => { expect(fx.deny).not.toHaveBeenCalled(); expect(fx.adminFrom).not.toHaveBeenCalled() })
afterAll(() => vi.unstubAllGlobals())
describe('external OCR hold', () => {
  it.each([rx, invoice])('requires attached auth (%#)', async fn => {
    await expect(fn({ data: { storagePath } })).rejects.toThrow('synthetic auth required')
    expect(fx.storage).not.toHaveBeenCalled(); expect(fx.callerFrom).not.toHaveBeenCalled()
  })
  it.each([rx, invoice])('rejects other owner and bad path (%#)', async fn => {
    for (const path of [otherId + '/private.png', userId + '/../private.png', userId + '/nested/private.png']) {
      await expect(fn({ data: { storagePath: path }, context: caller })).rejects.toThrow()
    }
    expect(fx.storage).not.toHaveBeenCalled(); expect(fx.actor).not.toHaveBeenCalled(); expect(fx.callerFrom).not.toHaveBeenCalled()
  })
  it('owned prescription held without signing or data access', async () => {
    const result = await rx({ data: { storagePath }, context: caller })
    expect(result).toEqual(expected); expect(JSON.stringify(result)).not.toContain(storagePath)
    expect(fx.storage).not.toHaveBeenCalled(); expect(fx.callerFrom).not.toHaveBeenCalled()
  })
  it('actual invoice scope check then hold, no sensitive payload', async () => {
    const result = await invoice({ data: { storagePath, sourceName: 'synthetic-private-supplier' }, context: caller })
    expect(result).toEqual(expected); expect(JSON.stringify(result)).not.toContain(storagePath)
    expect(JSON.stringify(result)).not.toContain('synthetic-private-supplier')
    expect(fx.callerFrom).toHaveBeenCalledExactlyOnceWith('organization_members')
    expect(fx.permission).toHaveBeenCalledExactlyOnceWith('has_org_permission', { _user_id: userId, _org_id: organizationId, _permission: 'ocr.purchase.draft' })
    expect(fx.storage).not.toHaveBeenCalled()
  })
  it.each([
    { data: [], error: null },
    { data: [{ organization_id: otherId, role: 'owner' }], error: null },
    { data: [{ organization_id: organizationId, role: 'owner' }, { organization_id: otherId, role: 'admin' }], error: null },
    { data: [{ organization_id: organizationId, role: 'pharmacist' }], error: null },
    { data: null, error: { message: 'synthetic raw error' } },
  ])('invalid membership receipt denied (%#)', async receipt => {
    fx.members.mockResolvedValue(receipt)
    await expect(invoice({ data: { storagePath }, context: caller })).rejects.toThrow()
    expect(fx.storage).not.toHaveBeenCalled(); expect(fx.permission).not.toHaveBeenCalled()
  })
  it.each([{ data: false, error: null }, { data: null, error: null }, { data: true, error: { message: 'synthetic denied' } }])('permission receipt denied (%#)', async receipt => {
    fx.permission.mockResolvedValue(receipt)
    await expect(invoice({ data: { storagePath }, context: caller })).rejects.toThrow('صلاحية الاستيراد الآمن')
    expect(fx.storage).not.toHaveBeenCalled()
  })
  it('private reviewed upload minting remains owner-bound and is not analysis', async () => {
    fx.storage.mockReturnValue({ createSignedUploadUrl: fx.signedUpload })
    fx.signedUpload.mockResolvedValue({ data: { token: 'synthetic-upload-token' }, error: null })
    const result = await upload({ data: { bucket: 'invoice-uploads', filename: 'review.png' }, context: caller })
    expect(result).toMatchObject({ path: expect.stringMatching(new RegExp('^' + userId + '/')), token: 'synthetic-upload-token', bucket: 'invoice-uploads' })
    expect(fx.storage).toHaveBeenCalledExactlyOnceWith('invoice-uploads'); expect(fx.signedUpload).toHaveBeenCalledTimes(1)
  })
  it('unchecked product image generic upload remains denied', async () => {
    await expect(upload({ data: { bucket: 'product-images', filename: 'review.png' }, context: caller })).rejects.toThrow()
    expect(fx.storage).not.toHaveBeenCalled()
  })
  it('direct helper held before inspecting getter or credential', async () => {
    const getImage = vi.fn(() => { throw Error('SYNTHETIC_PRIVATE_IMAGE') })
    vi.stubEnv('LOVABLE_API_KEY', 'synthetic-only')
    const schema = z.object({ value: z.string() })
    const request = { schema, systemPrompt: 'synthetic', userPrompt: 'synthetic', get imageUrl() { return getImage() } }
    try {
      await expect(callVision(request)).rejects.toMatchObject({ code: 'provider_admission_required' })
      await expect(callVision(null as unknown as VisionCallInput<typeof schema>)).rejects.toMatchObject({ code: 'provider_admission_required' })
      expect(getImage).not.toHaveBeenCalled()
    } finally { vi.unstubAllEnvs() }
  })
  it('UI retains manual/local review and does not collect Rx images for unavailable external analysis', () => {
    const lab = readFileSync(new URL('../src/routes/_authenticated/vision-lab.tsx', import.meta.url), 'utf8')
    const purchasing = readFileSync(new URL('../src/routes/_authenticated/purchasing.scan-invoice.tsx', import.meta.url), 'utf8')
    expect(lab).not.toContain('analyzePrescriptionImage'); expect(lab).not.toContain('analyzeInvoiceImage')
    expect(lab).not.toContain('createVisionUploadUrl'); expect(lab).toContain('uploadProductImageByBarcode')
    expect(purchasing).not.toContain('analyzeInvoiceImage'); expect(purchasing).toContain('createVisionUploadUrl')
    expect(purchasing).toContain('analyzeLocalOcrInvoice'); expect(purchasing).toContain('لم تُحلّل ولم تُنشأ مسودة شراء')
    expect(purchasing).not.toContain('setJobId(res.job_id)')
  })
})
