import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { calls, from, append, rpc } = vi.hoisted(() => {
  const calls: Array<{ table: string; values: unknown }> = []
  const from = vi.fn((table: string) => {
    const response = { data: { id: '00000000-0000-4000-8000-000000000001', title_ar: 'synthetic bundle' }, error: null }
    const chain = {
      select: () => chain, eq: () => chain,
      insert: (values: unknown) => { calls.push({ table, values }); return chain },
      single: async () => response, maybeSingle: async () => response,
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(response).then(resolve),
    }
    return chain
  })
  return { calls, from, append: vi.fn(), rpc: vi.fn(async () => ({ data: 1, error: null })) }
})
vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    let validate = (x: unknown) => x
    const chain = {
      validator: (fn: typeof validate) => { validate = fn; return chain },
      handler: (fn: (ctx: { data: unknown }) => unknown) => (args: { data: unknown }) => fn({ data: validate(args.data) }),
    }
    return chain
  },
}))
vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: unknown) => options }))
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from, rpc } }))
vi.mock('@/lib/supabase-public.server', () => ({ getPublicSupabase: () => ({ from }) }))
vi.mock('@/lib/integrations/google-sheets/client.server', () => ({ appendSheetRow: append, DEFAULT_SPREADSHEET_ID: 'synthetic-sheet', DEFAULT_SHEET_RANGE: 'A:E' }))
import { submitPrescriptionUpload, subscribeRefillReminder, orderHealthBundle } from '@/lib/store-requests.functions'
import { submitMedicalRequest } from '@/lib/medical-requests.functions'
import { Route } from '@/routes/api/public/hooks/crm-sync-retry'
const id = '00000000-0000-4000-8000-000000000001'
const person = { fullName: 'Synthetic Person', phone: '001234567' }
const hook = (Route as unknown as { server: { handlers: { POST: (ctx: { request: Request }) => Promise<Response> } } }).server.handlers.POST
const post = (secret = '') => hook({ request: new Request('http://localhost/api/public/hooks/crm-sync-retry', { method: 'POST', headers: { 'x-cron-secret': secret } }) })
beforeEach(() => { calls.length = 0; vi.clearAllMocks() })
afterEach(() => vi.unstubAllEnvs())
describe('registered intake handlers remain local while unverified CRM export is held', () => {
  it('prescription request retains its original local record and response', async () => {
    const result = await submitPrescriptionUpload({ data: { ...person, notes: 'synthetic notes' } })
    expect(result.id).toBe(id)
    expect(calls).toEqual([{ table: 'store_prescription_uploads', values: expect.objectContaining({ full_name: person.fullName, notes: 'synthetic notes' }) }])
    expect(append).not.toHaveBeenCalled()
  })
  it('refill subscription is retained locally', async () => {
    expect(await subscribeRefillReminder({ data: { ...person, productName: 'synthetic medicine' } })).toEqual({ ok: true })
    expect(calls).toEqual([{ table: 'store_refill_subscriptions', values: expect.objectContaining({ phone: person.phone, product_name: 'synthetic medicine' }) }])
    expect(append).not.toHaveBeenCalled()
  })
  it('bundle order is retained using the canonical bundle title', async () => {
    expect(await orderHealthBundle({ data: { ...person, bundleId: id, notes: 'synthetic order' } })).toEqual({ ok: true })
    expect(calls).toEqual([{ table: 'store_bundle_orders', values: expect.objectContaining({ bundle_id: id, bundle_title: 'synthetic bundle' }) }])
    expect(append).not.toHaveBeenCalled()
  })
  it('medical request is retained locally; its pre-existing separate notification queue is unchanged', async () => {
    expect(await submitMedicalRequest({ data: { full_name: person.fullName, phone: person.phone, request_type: 'consultation', note: 'synthetic note' } })).toEqual({ id, ok: true })
    expect(calls).toEqual([{ table: 'medical_requests', values: expect.objectContaining({ full_name: person.fullName, note: 'synthetic note' }) }])
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(append).not.toHaveBeenCalled()
  })
  it('cron without configured secret cannot act', async () => {
    vi.stubEnv('CRON_SECRET', '')
    expect((await post()).status).toBe(500)
    expect(from).not.toHaveBeenCalled()
  })
  it('cron with wrong secret cannot act', async () => {
    vi.stubEnv('CRON_SECRET', 'synthetic-secret')
    expect((await post('wrong-secret')).status).toBe(401)
    expect(from).not.toHaveBeenCalled()
  })
  it('authorized cron returns explicit hold, no false successful sends or replay', async () => {
    vi.stubEnv('CRON_SECRET', 'synthetic-secret')
    const res = await post('synthetic-secret')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, disposition: 'held_unverified_authorization', retried: 0, synced: 0, failed: 0, registrations: 0, exportHeld: true })
    expect(from).not.toHaveBeenCalled()
    expect(append).not.toHaveBeenCalled()
  })
})
