import { beforeEach, describe, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ resolveScope: vi.fn(), rpc: vi.fn(), from: vi.fn() }))
vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    const chain = { middleware: () => chain, validator: () => chain, handler: (fn: unknown) => fn }
    return chain
  },
}))
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }))
vi.mock('../src/lib/import-scope.server', () => ({ resolveImportScope: mocks.resolveScope }))
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { rpc: mocks.rpc, from: mocks.from } }))
import { createDraftPoFromInvoice } from '../src/lib/invoice-intake.functions'
import { commitSbdmaImport } from '../src/lib/sbdma-import.functions'

const userId = '11111111-1111-4111-8111-111111111111'
const organizationId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const jobId = '10000000-0000-4000-8000-000000000001'
const supplierId = 'aaaaaaaa-0000-4000-8000-000000000002'
const warehouseId = 'aaaaaaaa-0000-4000-8000-000000000003'
const context = { userId, supabase: { from: mocks.from } }
const data = { jobId, supplierId, warehouseId, currency: 'YER', notes: null, organizationId: 'foreign', userId: 'foreign' }
const runDraft = createDraftPoFromInvoice as unknown as (x: { context: typeof context; data: typeof data }) => Promise<{ ok: boolean; reused?: boolean }>
const runPrice = commitSbdmaImport as unknown as (x: { context: typeof context; data: { job_id: string } }) => Promise<unknown>
const response = { poId: '20000000-0000-4000-8000-000000000001', code: 'PO-OCR-' + jobId, linesCreated: 2, reused: false }
beforeEach(() => {
  vi.resetAllMocks()
  mocks.resolveScope.mockResolvedValue({ userId, organizationId })
  mocks.rpc.mockResolvedValue({ data: response, error: null })
  mocks.from.mockImplementation(() => { throw new Error('Direct table write forbidden in draft handler') })
})
describe('actual OCR draft handler with synthetic dependencies', () => {
  it('passes trusted identity only to the atomic RPC', async () => {
    expect(await runDraft({ data, context })).toMatchObject({ ok: true, reused: false })
    expect(mocks.resolveScope).toHaveBeenCalledWith(context, 'ocr.purchase.draft')
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('create_ocr_purchase_draft_candidate', {
      p_user: userId, p_org: organizationId, p_job: jobId, p_supplier: supplierId,
      p_warehouse: warehouseId, p_currency: 'YER', p_notes: null,
    })
    expect(mocks.from).not.toHaveBeenCalled()
  })
  it('denied authorization cannot call RPC', async () => {
    mocks.resolveScope.mockRejectedValue(new Error('Denied'))
    expect(await runDraft({ data, context })).toMatchObject({ ok: false })
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
  it('missing RPC or failed transaction has no direct-insert fallback', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' } })
    expect(await runDraft({ data, context })).toMatchObject({ ok: false })
    expect(mocks.from).not.toHaveBeenCalled()
  })
  it('returns existing draft on retry', async () => {
    mocks.rpc.mockResolvedValue({ data: { ...response, reused: true }, error: null })
    expect(await runDraft({ data, context })).toMatchObject({ ok: true, reused: true })
  })
  it('rejects foreign response code', async () => {
    mocks.rpc.mockResolvedValue({ data: { ...response, code: 'PO-OCR-foreign' }, error: null })
    expect(await runDraft({ data, context })).toMatchObject({ ok: false })
  })
  it('price commit remains closed and cannot access tables or RPC', async () => {
    await expect(runPrice({ context, data: { job_id: jobId } })).rejects.toThrow()
    expect(mocks.rpc).not.toHaveBeenCalled()
    expect(mocks.from).not.toHaveBeenCalled()
  })
})
