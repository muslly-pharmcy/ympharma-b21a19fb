import { beforeEach, describe, expect, it, vi } from 'vitest'
import { executeAtomicOcrDraft, rejectUnapprovedPriceCommit } from '../src/lib/ocr-draft-execution.server'

const userId = '11111111-1111-4111-8111-111111111111'
const organizationId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const jobId = '10000000-0000-4000-8000-000000000001'
const supplierId = 'aaaaaaaa-0000-4000-8000-000000000002'
const warehouseId = 'aaaaaaaa-0000-4000-8000-000000000003'
const input = { jobId, supplierId, warehouseId, currency: 'YER' as const, notes: null, organizationId: 'foreign', userId: 'foreign' }
const response = { poId: '20000000-0000-4000-8000-000000000001', code: 'PO-OCR-' + jobId, linesCreated: 2, reused: false }
const resolve = vi.fn(async () => ({ userId, organizationId }))
const rpc = vi.fn<(args: { p_user: string; p_org: string; p_job: string; p_supplier: string; p_warehouse: string; p_currency: string; p_notes: string | null }) => Promise<{ data: unknown; error: unknown }>>()
beforeEach(() => {
  vi.resetAllMocks()
  resolve.mockResolvedValue({ userId, organizationId })
  rpc.mockResolvedValue({ data: response, error: null })
})
describe('server atomic OCR execution boundary', () => {
  it('passes trusted scope only to the RPC', async () => {
    expect(await executeAtomicOcrDraft(input, resolve, rpc)).toMatchObject({ ok: true, reused: false })
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith({
      p_user: userId, p_org: organizationId, p_job: jobId, p_supplier: supplierId,
      p_warehouse: warehouseId, p_currency: 'YER', p_notes: null,
    })
  })
  it('denied authorization cannot call RPC', async () => {
    resolve.mockRejectedValue(new Error('Denied'))
    expect(await executeAtomicOcrDraft(input, resolve, rpc)).toMatchObject({ ok: false })
    expect(rpc).not.toHaveBeenCalled()
  })
  it('missing RPC or failed transaction has no retry or insert fallback', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' } })
    expect(await executeAtomicOcrDraft(input, resolve, rpc)).toMatchObject({ ok: false })
    expect(rpc).toHaveBeenCalledTimes(1)
  })
  it('returns existing draft on idempotent retry', async () => {
    rpc.mockResolvedValue({ data: { ...response, reused: true }, error: null })
    expect(await executeAtomicOcrDraft(input, resolve, rpc)).toMatchObject({ ok: true, reused: true })
  })
  it('rejects foreign response code', async () => {
    rpc.mockResolvedValue({ data: { ...response, code: 'PO-OCR-foreign' }, error: null })
    expect(await executeAtomicOcrDraft(input, resolve, rpc)).toMatchObject({ ok: false })
  })
  it('price commit remains closed after successful authorization', async () => {
    await expect(rejectUnapprovedPriceCommit(resolve)).rejects.toThrow()
    expect(resolve).toHaveBeenCalledTimes(1)
    expect(rpc).not.toHaveBeenCalled()
  })
})
