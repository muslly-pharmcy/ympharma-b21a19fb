import { afterEach, describe, expect, it, vi } from 'vitest'
import { submitMedicalRequestServer } from '@/lib/medical-requests.server'
import { getPublicSupabase } from '@/lib/supabase-public.server'

// Real parser and isolated database; no use of the application's actual URL or key.
vi.mock('@/lib/supabase-public.server', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return {
    getPublicSupabase: () => createClient('http://127.0.0.1:3115', 'synthetic-only', {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => {
        const url = new URL(String(input))
        if (url.origin !== 'http://127.0.0.1:3115' || !url.pathname.startsWith('/rest/v1/')) {
          throw new Error('Unexpected fixture connection')
        }
        url.pathname = url.pathname.replace('/rest/v1/', '/')
        const headers = new Headers(init?.headers)
        headers.delete('authorization')
        headers.delete('apikey')
        return fetch(url, { ...init, headers })
      } },
    }),
  }
})
vi.mock('@/integrations/supabase/client.server', () => ({
  supabaseAdmin: { rpc: () => { throw new Error('Fixture forbids sending email') } },
}))
afterEach(() => vi.unstubAllEnvs())

describe.skipIf(process.env.MEDICAL_INTAKE_POSTGREST !== '1')('HTTP guest medical intake on isolated PostgreSQL/PostgREST', () => {
  it('reproduces denied returning, confirms one write and rejects simultaneous duplicates without guest SELECT', async () => {
    vi.stubEnv('PHARMACY_INBOX_EMAIL', '')
    vi.stubEnv('VERIFIED_MEDICAL_NOTIFICATION_INBOX', '')
    const guest = getPublicSupabase()
    const old = await guest.from('medical_requests').insert({
      full_name: 'Synthetic Baseline', phone: '777000000', request_type: 'other',
    }).select('id, created_at').single()
    expect(old.error?.code).toBe('42501')
    const id = '40d33b09-c987-4909-bad0-fc805f41f0aa'
    const input = { request_id: id, full_name: 'Synthetic Person', phone: '777000000', request_type: 'other', note: 'synthetic inquiry' }
    const receipts = await Promise.allSettled([submitMedicalRequestServer(input), submitMedicalRequestServer(input)])
    expect(receipts.filter(x => x.status === 'fulfilled')).toEqual([{ status: 'fulfilled', value: { id, ok: true } }])
    expect(receipts.filter(x => x.status === 'rejected')).toHaveLength(1)
    const hidden = await guest.from('medical_requests').select('id,full_name').eq('id', id)
    expect(hidden.error).toBeNull()
    expect(hidden.data).toEqual([])
    const illegal = await guest.from('medical_requests').insert({
      full_name: 'Synthetic Invalid Status', phone: '777000000', request_type: 'other', status: 'done',
    })
    expect(illegal.error?.code).toBe('42501')
  })
})
