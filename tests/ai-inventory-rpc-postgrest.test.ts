import {describe,expect,it,vi,beforeAll,afterAll} from 'vitest'
vi.mock('@/integrations/supabase/client.server',async()=>{
 const {createClient}=await import('@supabase/supabase-js')
 const {createHmac:sign}=await import('node:crypto')
 if(process.env.INVENTORY_RPC_FIXTURE!=='1')return {supabaseAdmin:null}
 const secret=process.env.INVENTORY_FIXTURE_JWT
 if(!secret)throw Error('Isolated fixture JWT required')
 const enc=(x:unknown)=>Buffer.from(JSON.stringify(x)).toString('base64url')
 const payload=enc({alg:'HS256',typ:'JWT'})+'.'+enc({role:'service_role',exp:Math.floor(Date.now()/1000)+180})
 const jwt=payload+'.'+sign('sha256',secret).update(payload).digest('base64url')
 return {supabaseAdmin:createClient('http://127.0.0.1:3112','synthetic-only',{
   auth:{persistSession:false,autoRefreshToken:false},
   global:{fetch:(input,init)=>{
    const target=new URL(String(input))
    if(target.origin!=='http://127.0.0.1:3112'||!target.pathname.startsWith('/rest/v1/'))throw Error('Unexpected isolated RPC target')
    target.pathname=target.pathname.replace('/rest/v1/','/')
    const headers=new Headers(init?.headers);headers.delete('apikey');headers.set('authorization','Bearer '+jwt)
    return fetch(target,{...init,headers})
   }},
 })}
})
import {getTool} from '@/lib/ai/tools.server'
import type {Actor} from '@/lib/session.server'
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const actor={userId:id(3),organizationId:id(1),branchId:id(8),orgRole:'pharmacist',roles:[]} as Actor
const call=(key:string,input:Record<string,unknown>,override:Partial<Actor>={})=>getTool(key)!.execute({actor:{...actor,...override}},input)
describe.skipIf(process.env.INVENTORY_RPC_FIXTURE!=='1')('actual server tool invocation through isolated RPCs',()=>{
 beforeAll(()=>vi.stubEnv('AI_INVENTORY_RPC_V1','true'))
 afterAll(()=>vi.unstubAllEnvs())
 it('reports an exact stock total despite REST 1000-row limit',async()=>{
  expect(await call('store_query',{productId:id(20)})).toMatchObject({ok:true,data:{stock_total:12500,tracked_batch_count:100000,stock_total_kind:'on_hand_not_sellable_availability'}})
 })
 it('returns real scoped catalog counts, only an explicitly labelled preview',async()=>{
  const result=await call('search_products',{query:'bulk product',limit:50})
  expect(result).toMatchObject({ok:true,data:{total_matching:15000,returned_count:50,truncated:true,retail_price_claimed:false,clinical_verified:false}})
  expect((result.data as {items:unknown[]}).items).toHaveLength(50)
 })
 it('never exposes private foreign product fields via approved shared identity',async()=>{
  const result=await call('search_products',{query:'fixture',limit:50})
  const items=(result.data as {items:Array<{id:string;store_code:string|null;supplier_name_text:string|null}>}).items
  expect(items.map(x=>x.id).sort()).toEqual([id(20),id(21),id(23)].sort())
  expect(items.find(x=>x.id===id(21))).toMatchObject({store_code:null,supplier_name_text:null})
  expect(await call('store_query',{productId:id(22)})).toMatchObject({ok:false})
 })
 it('returns verified scoped batch and expiry previews without other tenant identities',async()=>{
  expect(await call('get_product_stock',{product_id:id(20)})).toMatchObject({ok:true,data:{total_batches:100000,returned_count:20,truncated:true,on_hand_not_sellable:true}})
  expect(await call('get_product_stock',{product_id:id(22)})).toMatchObject({ok:true,data:{total_batches:0,returned_count:0,batches:[]}})
  expect(await call('list_expiring_soon',{days:60})).toMatchObject({ok:true,data:{total_batches:115001,returned_count:50,truncated:true,on_hand_not_sellable:true}})
 })
 it('returns low-stock totals under real row cap and denies wrong actor or branch',async()=>{
  expect(await call('list_low_stock',{threshold:1})).toMatchObject({ok:true,data:{total_matching:15001,returned_count:25,truncated:true}})
  expect(await call('search_products',{query:'fixture'},{branchId:id(9)})).toMatchObject({ok:false})
  expect(await call('list_low_stock',{threshold:1},{orgRole:'customer'})).toMatchObject({ok:false})
 })
})
