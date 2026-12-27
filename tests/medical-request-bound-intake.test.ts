import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

// Set before importing the code under test. Any unexpected fetch is blocked
// even if the application catches the error; teardown also fails the test.
const outbound = vi.hoisted(() => {
  const fetch = vi.fn(() => { throw new Error('SYNTHETIC_TEST_NETWORK_DENIED') })
  vi.stubGlobal('fetch', fetch)
  return { fetch }
})
afterEach(() => {
  try { expect(outbound.fetch).not.toHaveBeenCalled() }
  finally { outbound.fetch.mockClear() }
})
afterAll(() => {
  try { expect(outbound.fetch).not.toHaveBeenCalled() }
  finally { vi.unstubAllGlobals() }
})
it('enforces the synthetic network denial before transport', () => {
  try {
    expect(() => globalThis.fetch('https://example.invalid/blocked')).toThrow('SYNTHETIC_TEST_NETWORK_DENIED')
    expect(outbound.fetch).toHaveBeenCalledTimes(1)
  } finally { outbound.fetch.mockClear() }
})
import { submitBoundMedicalRequest, submitBoundMedicalRequestServer } from '../src/lib/medical-request-bound-intake.server'
const backend = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: backend }))
vi.mock('@/lib/backend/admin.server', () => ({ supabaseAdmin: backend }))
afterEach(() => { vi.unstubAllEnvs(); backend.rpc.mockReset() })
const org='10000000-0000-4000-8000-000000000001'
const requestId='30000000-0000-4000-8000-000000000001'
const synthetic={request_id:requestId,full_name:'synthetic test',phone:'1234567',request_type:'other',note:'fixture'}
const generic='تعذّر تأكيد تسجيل الطلب'
const call=()=>vi.fn(async()=>({data:requestId,error:null,status:200}))
describe('trusted intake source binding',()=>{
  it('server wrapper takes organization only from server env and calls one named RPC', async () => {
    vi.stubEnv('VERIFIED_MEDICAL_REQUEST_SOURCE_ORG_ID', org)
    backend.rpc.mockResolvedValue({ data: requestId, error: null, status: 200 })
    expect(await submitBoundMedicalRequestServer(synthetic)).toEqual({ id: requestId, ok: true })
    expect(backend.rpc).toHaveBeenCalledExactlyOnceWith('submit_bound_medical_request', {
      p_request_id: requestId, p_organization_id: org, p_full_name: 'synthetic test',
      p_phone: '1234567', p_request_type: 'other', p_note: 'fixture',
    })
  })
  it('server wrapper never calls backend when env absent', async () => {
    vi.stubEnv('VERIFIED_MEDICAL_REQUEST_SOURCE_ORG_ID', undefined)
    await expect(submitBoundMedicalRequestServer(synthetic)).rejects.toThrow(generic)
    expect(backend.rpc).not.toHaveBeenCalled()
  })
  it('does not invoke the database without explicitly verified organization config',async()=>{
    const rpc=call()
    await expect(submitBoundMedicalRequest(synthetic,undefined,rpc)).rejects.toThrow(generic)
    await expect(submitBoundMedicalRequest(synthetic,'invalid',rpc)).rejects.toThrow(generic)
    expect(rpc).not.toHaveBeenCalled()
  })
  it('rejects caller-supplied organization, source and arbitrary properties',async()=>{
    const rpc=call()
    for(const field of [{organization_id:org},{source_key:'other'},{status:'done'}]) {
      await expect(submitBoundMedicalRequest({...synthetic,...field},org,rpc)).rejects.toThrow(generic)
    }
    expect(rpc).not.toHaveBeenCalled()
  })
  it('sends only a fixed RPC and explicit server-configured organization',async()=>{
    const rpc=call()
    expect(await submitBoundMedicalRequest(synthetic,org,rpc)).toEqual({id:requestId,ok:true})
    expect(rpc).toHaveBeenCalledExactlyOnceWith({
      p_request_id:requestId,p_organization_id:org,p_full_name:'synthetic test',p_phone:'1234567',p_request_type:'other',p_note:'fixture',
    })
  })
  it('accepts only exact successful receipt, never leaked details or mismatched IDs',async()=>{
    for (const reply of [
      {data:null,error:{message:'secret note or database detail'},status:403},
      {data:null,error:null,status:200},
      {data:'30000000-0000-4000-8000-000000000002',error:null,status:200},
      {data:requestId,error:null,status:500},
      {data:requestId,error:{code:'23505'},status:409},
    ]) {
      const rpc=vi.fn(async()=>reply)
      await expect(submitBoundMedicalRequest(synthetic,org,rpc)).rejects.toThrow(generic)
      expect(rpc).toHaveBeenCalledTimes(1)
    }
  })
  it('never retries or reads data after a network exception',async()=>{
    const rpc=vi.fn(async()=>{throw new Error('secret provider detail')})
    await expect(submitBoundMedicalRequest(synthetic,org,rpc)).rejects.toThrow(generic)
    expect(rpc).toHaveBeenCalledTimes(1)
  })
})
