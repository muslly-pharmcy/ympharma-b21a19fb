import { describe, expect, it, vi } from 'vitest'
vi.mock('@/integrations/supabase/client.server', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return { supabaseAdmin: createClient('http://127.0.0.1:3100','synthetic-local-only',{
    auth:{persistSession:false,autoRefreshToken:false},
    global:{fetch:async(input,init)=>{
      const target=new URL(String(input))
      if(target.origin!=='http://127.0.0.1:3100'||!target.pathname.startsWith('/rest/v1/'))throw Error('Unexpected fixture target')
      target.pathname=target.pathname.replace('/rest/v1/','/')
      const headers=new Headers(init?.headers);headers.delete('authorization');headers.delete('apikey')
      return fetch(target,{...init,headers})
    }},
  }) }
})
import { getTool } from '@/lib/ai/tools.server'
import type { Actor } from '@/lib/session.server'
const actor={organizationId:'org-a',branchId:'a-one',orgRole:'manager',roles:[]} as Actor
const call=(override: Partial<Actor>={})=>getTool('ops_snapshot')!.execute({actor:{...actor,...override}}, {})
describe.skipIf(process.env.CATALOG_FIXTURE_POSTGREST!=='1')('actual isolated operational snapshot REST counts',()=>{
  it('uses exact branch counts above REST row cap while excluding inconsistent warehouses',async()=>{
    expect(await call()).toEqual({ok:true,data:{open_purchase_orders:1201,active_prescriptions:1302,pending_claims:1403}})
  })
  it('retains correct totals for org-wide actor and second branch',async()=>{
    expect(await call({branchId:null})).toEqual({ok:true,data:{open_purchase_orders:1207,active_prescriptions:1309,pending_claims:1411}})
    expect(await call({branchId:'a-two'})).toEqual({ok:true,data:{open_purchase_orders:5,active_prescriptions:6,pending_claims:7}})
  })
  it('returns actual known empty scope and denies unauthorized role',async()=>{
    expect(await call({branchId:'a-empty'})).toEqual({ok:true,data:{open_purchase_orders:0,active_prescriptions:0,pending_claims:0}})
    expect(await call({branchId:'untracked'})).toMatchObject({ok:false})
    expect(await call({branchId:'b-one'})).toMatchObject({ok:false})
    expect(await call({orgRole:'customer'})).toMatchObject({ok:false})
  })
})
