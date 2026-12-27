import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
const { from, insert, select, rpc, sync } = vi.hoisted(() => ({from:vi.fn(),insert:vi.fn(),select:vi.fn(),rpc:vi.fn(),sync:vi.fn()}))
vi.mock('@/lib/supabase-public.server',()=>({ getPublicSupabase:()=>({from}) }))
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{rpc}}))
vi.mock('@/lib/integrations/google-sheets/sync.server',()=>({syncCrmEvent:sync}))
import {submitMedicalRequestServer} from '@/lib/medical-requests.server'
const id='40d33b09-c987-4909-bad0-fc805f41f0aa'
const data={request_id:id,full_name:'Synthetic Person',phone:'777000000',request_type:'consultation',note:'Synthetic inquiry'}
const authError={code:'42501',message:'private RLS',details:null,hint:null}
function result(status=201,error:unknown=null) {
 return Object.assign(Promise.resolve({data:null,error,status}),{select})
}
beforeEach(()=>{
 vi.stubGlobal('fetch', () => { throw Error('Unit fixture forbids external network access') })
 vi.clearAllMocks()
 from.mockReturnValue({insert})
 select.mockReturnValue({single:async()=>({data:null,error:authError,status:403})})
 insert.mockImplementation(()=>result())
 rpc.mockResolvedValue({error:null})
 vi.stubEnv('PHARMACY_INBOX_EMAIL','')
 vi.stubEnv('VERIFIED_MEDICAL_NOTIFICATION_INBOX','')
})
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs()})
describe('guest request receipt privacy and retry',()=>{
 it('saves with caller attempt id and authentic 201, never asks for SELECT',async()=>{
  expect(await submitMedicalRequestServer(data)).toEqual({id,ok:true})
  expect(from).toHaveBeenCalledWith('medical_requests')
  expect(insert.mock.calls[0]?.[0]).toMatchObject({id,status:'new',phone:data.phone})
  expect(select).not.toHaveBeenCalled()
  expect(sync).not.toHaveBeenCalled()
  expect(rpc).not.toHaveBeenCalled()
 })
 it('withholds receipt and notifications when insert fails',async()=>{
  insert.mockImplementation(()=>result(403,authError))
  await expect(submitMedicalRequestServer(data)).rejects.toThrow()
  expect(rpc).not.toHaveBeenCalled(); expect(sync).not.toHaveBeenCalled()
 })
 it('does not assume a null error with unknown HTTP status is saved',async()=>{
  insert.mockImplementation(()=>result(200))
  await expect(submitMedicalRequestServer(data)).rejects.toThrow()
  expect(rpc).not.toHaveBeenCalled()
 })
 it('duplicate UUID never causes a second success or email',async()=>{
  insert.mockImplementationOnce(()=>result()).mockImplementationOnce(()=>result(409,{code:'23505',message:'duplicate'}))
  vi.stubEnv('PHARMACY_INBOX_EMAIL','verified@example.invalid')
  vi.stubEnv('VERIFIED_MEDICAL_NOTIFICATION_INBOX','verified@example.invalid')
  await expect(submitMedicalRequestServer(data)).resolves.toEqual({id,ok:true})
  await expect(submitMedicalRequestServer(data)).rejects.toThrow()
  expect(insert.mock.calls.map(c=>c[0].id)).toEqual([id,id])
  expect(rpc).toHaveBeenCalledTimes(1)
  expect(sync).not.toHaveBeenCalled()
 })
 it('only a matched verified mailbox gets generic alert with no contact or health data',async()=>{
  vi.stubEnv('PHARMACY_INBOX_EMAIL','verified@example.invalid')
  vi.stubEnv('VERIFIED_MEDICAL_NOTIFICATION_INBOX','verified@example.invalid')
  await submitMedicalRequestServer(data)
  expect(rpc).toHaveBeenCalledTimes(1)
  const payload=JSON.stringify(rpc.mock.calls[0])
  for(const secret of [id,data.full_name,data.phone,data.note,data.request_type])expect(payload).not.toContain(secret)
  expect(sync).not.toHaveBeenCalled()
 })
 it.each([{}, {request_id:'bad'}, {phone:'not a phone'}, {request_type:'invalid'}, {note:'x'.repeat(501)}])('rejects malformed input or overly broad free text without a DB write: %j',async patch=>{
  const sample:Record<string,unknown>={...data,...patch}; if(!Object.keys(patch).length)delete sample.request_id
  await expect(submitMedicalRequestServer(sample)).rejects.toThrow()
  expect(from).not.toHaveBeenCalled()
 })
 it('server accepts Arabic/Persian digits and normalizes them',async()=>{
  await submitMedicalRequestServer({...data,phone:'+٩٦٧ ٧٧٧٠٠٠٠٠٠'})
  expect(insert.mock.calls[0][0].phone).toBe('+967777000000')
 })
})
