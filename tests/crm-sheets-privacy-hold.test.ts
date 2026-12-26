import { beforeEach, describe, expect, it, vi } from 'vitest'
import { syncCrmEvent, retryPendingCrmSync, syncNewRegistrations, type CrmSource } from '@/lib/integrations/google-sheets/sync.server'

const { db, append, query } = vi.hoisted(() => {
  const query: Record<string, unknown> = {}
  const result = { data: [{ id: 'synthetic-id', payload: { fullName: 'synthetic', phone: '00123' }, attempts: 1 }], error: null }
  for (const name of ['insert','select','single','in','eq','lt','order','limit','update','gte']) {
    query[name] = vi.fn(() => query)
  }
  query.then = (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve)
  const db = { from: vi.fn(() => query) }
  const append = vi.fn(async () => ({ ok: true, status: 200, via: 'gateway' }))
  return { db, append, query }
})
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: db }))
vi.mock('@/lib/integrations/google-sheets/client.server', () => ({ appendSheetRow: append, DEFAULT_SPREADSHEET_ID: 'synthetic-sheet', DEFAULT_SHEET_RANGE: 'A:E' }))

const held = 'held_unverified_authorization'
const event = { source: 'inquiry' as CrmSource, category: 'synthetic prescription', fullName: 'synthetic person', phone: '00123', details: 'synthetic private notes' }
beforeEach(() => { vi.clearAllMocks() })
describe('unverified legacy CRM export hold', () => {
  it.each(['registration', 'order', 'inquiry', 'whatsapp'] as CrmSource[])('holds %s without reading global configuration or copying a second record', async source => {
    expect(await syncCrmEvent({ ...event, source })).toEqual({ logged: false, synced: false, disposition: held })
    expect(db.from).not.toHaveBeenCalled()
    expect(append).not.toHaveBeenCalled()
  })
  it('does not accept an injected event field as evidence of approval', async () => {
    const forged = { ...event, consent: true, organizationId: 'synthetic-tenant', role: 'owner', destination: 'approved' }
    expect(await syncCrmEvent(forged)).toMatchObject({ synced: false, disposition: held })
    expect(db.from).not.toHaveBeenCalled()
    expect(append).not.toHaveBeenCalled()
  })
  it('holds existing ambiguous pending rows without reading or updating them', async () => {
    expect(await retryPendingCrmSync(100)).toEqual({ retried: 0, synced: 0, failed: 0, disposition: held })
    expect(db.from).not.toHaveBeenCalled()
    expect(query.update).not.toHaveBeenCalled()
    expect(append).not.toHaveBeenCalled()
  })
  it('cannot replay pending rows from concurrent retry invocations', async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => retryPendingCrmSync(100)))
    expect(results.every(r => r.retried === 0 && 'disposition' in r && r.disposition === held)).toBe(true)
    expect(db.from).not.toHaveBeenCalled()
    expect(append).not.toHaveBeenCalled()
  })
  it('does not scan registrations from any tenant for a backfill', async () => {
    expect(await syncNewRegistrations(48, 50)).toEqual({ synced: 0, disposition: held })
    expect(db.from).not.toHaveBeenCalled()
    expect(append).not.toHaveBeenCalled()
  })
})
