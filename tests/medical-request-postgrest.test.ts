import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { submitMedicalRequestServer } from '@/lib/medical-requests.server'
import { getPublicSupabase } from '@/lib/supabase-public.server'

const fixtureOrigin = process.env.MEDICAL_INTAKE_FIXTURE_ORIGIN ?? 'http://127.0.0.1:3115'
if (!['http://127.0.0.1:3115','http://intake-api:3000'].includes(fixtureOrigin)) throw Error('Unknown fixture origin')

const { wire } = vi.hoisted(() => ({ wire: [] as Array<{ method: string; id?: string; prefer: string | null; status: number; code?: string }> }))

// Real parser and isolated database; no use of the application's actual URL or key.
vi.mock('@/lib/supabase-public.server', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return {
    getPublicSupabase: () => createClient(fixtureOrigin, 'synthetic-only', {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: async (input, init) => {
        const url = new URL(String(input))
        if (url.origin !== fixtureOrigin || !url.pathname.startsWith('/rest/v1/')) {
          throw new Error('Unexpected fixture connection')
        }
        url.pathname = url.pathname.replace('/rest/v1/', '/')
        const headers = new Headers(init?.headers)
        headers.delete('authorization')
        headers.delete('apikey')
        const result = await fetch(url, { ...init, headers })
        const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {}
        const error = result.ok ? undefined : await result.clone().json().catch(() => ({}))
        wire.push({ method: init?.method ?? 'GET', id: body.id, prefer: headers.get('Prefer'), status: result.status, code: error?.code })
        return result
      } },
    }),
  }
})
vi.mock('@/integrations/supabase/client.server', () => ({
  supabaseAdmin: { rpc: () => { throw new Error('Fixture forbids sending email') } },
}))
beforeEach(() => {
  const isolatedFetch = globalThis.fetch
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    if (url.origin !== fixtureOrigin) throw Error('Fixture forbids external network access')
    return isolatedFetch(input, init)
  })
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe.skipIf(process.env.MEDICAL_INTAKE_POSTGREST !== '1')('HTTP guest medical intake on isolated PostgreSQL/PostgREST', () => {
  it('reproduces denied returning, confirms one write and rejects simultaneous duplicates without guest SELECT', async () => {
    vi.stubEnv('PHARMACY_INBOX_EMAIL', '')
    vi.stubEnv('VERIFIED_MEDICAL_NOTIFICATION_INBOX', '')
    const rawId = '26f96e4a-506a-4e81-8a54-244bbdce409e'
    const rawBody = JSON.stringify({id:rawId,full_name:'Synthetic Wire',phone:'777000000',request_type:'other',status:'new'})
    const rawOpts = {method:'POST',headers:{'Content-Type':'application/json',Prefer:'return=minimal'},body:rawBody}
    const response1 = await fetch(fixtureOrigin+'/medical_requests', rawOpts)
    const response2 = await fetch(fixtureOrigin+'/medical_requests', rawOpts)
    console.info('raw duplicate status',response1.status,response2.status,await response2.clone().json().catch(()=>null))
    expect(response1.status).toBe(201)
    expect(response2.status).toBe(409)
    expect((await response2.json()).code).toBe('23505')
    const guest = getPublicSupabase()
    const old = await guest.from('medical_requests').insert({
      full_name: 'Synthetic Baseline', phone: '777000000', request_type: 'other',
    }).select('id, created_at').single()
    expect(old.error?.code).toBe('42501')
    const id = '40d33b09-c987-4909-bad0-fc805f41f0aa'
    const input = { request_id: id, full_name: 'Synthetic Person', phone: '777000000', request_type: 'other', note: 'synthetic inquiry' }
    const receipts = await Promise.allSettled([submitMedicalRequestServer(input), submitMedicalRequestServer(input)])
    console.info('synthetic wire evidence',JSON.stringify(wire))
    expect(wire.filter(x=>x.id===id).map(x=>x.status).sort()).toEqual([201,409])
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
