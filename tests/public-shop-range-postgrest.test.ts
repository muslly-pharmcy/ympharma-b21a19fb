import {describe,expect,it} from 'vitest'
import {createClient} from '@supabase/supabase-js'
import {readPublicCatalogPage} from '@/lib/public-catalog-page'
describe.skipIf(process.env.CATALOG_FIXTURE_POSTGREST!=='1')('actual isolated PostgREST public paging',()=>{
 it('matches the real 416 and recovers the identical public-only exact filter',async()=>{
  const sb=createClient('http://127.0.0.1:3100','synthetic-only',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>{
   const u=new URL(String(input));if(u.origin!=='http://127.0.0.1:3100'||!u.pathname.startsWith('/rest/v1/'))throw Error('Unexpected fixture host')
   u.pathname=u.pathname.replace('/rest/v1/','/');const headers=new Headers(init?.headers);headers.delete('authorization');headers.delete('apikey');return fetch(u,{...init,headers})
  }}})
  const filtered=(head=false)=>sb.from('catalog_products').select('id',{head,count:'exact'}).eq('is_public',true).eq('status','approved').eq('id','a')
  const reply=await filtered().order('id').range(24,47)
  expect(reply.status).toBe(416);expect(reply.error?.code).toBe('PGRST103')
  const recovered=await readPublicCatalogPage(reply,24,24,()=>filtered(true))
  expect(recovered).toEqual({rows:[],total:1})
  const first=await filtered().order('id').range(0,23)
  expect(await readPublicCatalogPage(first,0,24,()=>filtered(true))).toEqual({rows:[{id:'a'}],total:1})
  const hidden=await sb.from('catalog_products').select('id',{count:'exact'}).eq('is_public',true).eq('status','approved').eq('id','hidden').range(0,23)
  expect(await readPublicCatalogPage(hidden,0,24,()=>filtered(true))).toEqual({rows:[],total:0})
 })
})
