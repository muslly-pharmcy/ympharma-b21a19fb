import { describe, expect, it, vi } from 'vitest'
import { submitMedicalRequestServer } from '@/lib/medical-requests.server'
const { wire, rows } = vi.hoisted(()=>({wire: [] as Array<{id: string; status: number; prefer: string|null}>,rows:new Set<string>()}))
vi.mock('@/lib/supabase-public.server', async () => {
  const {createClient}=await import('@supabase/supabase-js')
  return {getPublicSupabase:()=>createClient('http://127.0.0.1:3115','synthetic-only',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(input,init)=>{
    if (!String(input).startsWith('http://127.0.0.1:3115/rest/v1/medical_requests')) throw Error('Unexpected endpoint')
    const body=JSON.parse(String(init?.body))
    const id=body.id
    const status=rows.has(id)?409:201
    rows.add(id)
    wire.push({id,status,prefer:new Headers(init?.headers).get('Prefer')})
    return new Response(status===409?JSON.stringify({code:'23505',message:'synthetic duplicate'}):null,{status,headers:{'Content-Type':'application/json'}})
  }}})}
})
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{rpc:()=>{throw Error('No outbound adapters')}}}))
describe('real Supabase SDK against synthetic in-memory wire fixture (not native HTTP/DB)',()=>{
  it('sends both identical attempt IDs and propagates a simulated 409, even with simultaneous attempts',async()=>{
    vi.stubGlobal('fetch',()=>{throw Error('SDK fixture forbids external network access')})
    vi.stubEnv('PHARMACY_INBOX_EMAIL','')
    vi.stubEnv('VERIFIED_MEDICAL_NOTIFICATION_INBOX','')
    try {
      const id='40d33b09-c987-4909-bad0-fc805f41f0aa'
      const input={request_id:id,full_name:'Synthetic Person',phone:'777000000',request_type:'other'}
      const results=await Promise.allSettled([submitMedicalRequestServer(input),submitMedicalRequestServer(input)])
      console.info('Synthetic SDK wire',wire)
      expect(wire.map(x=>x.id)).toEqual([id,id])
      expect(wire.map(x=>x.status).sort()).toEqual([201,409])
      expect(results.filter(x=>x.status==='fulfilled')).toEqual([{status:'fulfilled',value:{id,ok:true}}])
      expect(results.filter(x=>x.status==='rejected')).toHaveLength(1)
      expect(rows.size).toBe(1)
    } finally {vi.unstubAllGlobals();vi.unstubAllEnvs()}
  })
})
