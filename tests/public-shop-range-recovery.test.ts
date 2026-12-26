import {beforeEach,describe,expect,it,vi} from 'vitest'
const {from,calls,replies}=vi.hoisted(()=>({from:vi.fn(),calls:[] as Array<Record<string,unknown>>,replies:[] as unknown[]}))
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{
 let validator:(x:unknown)=>unknown=(x)=>x
 const fn={validator(next:(x:unknown)=>unknown){validator=next;return fn},middleware(){return fn},handler(handler:(args:{data:unknown})=>unknown){return (args:{data:unknown})=>handler({data:validator(args.data)})}}
 return fn
}}))
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}))
vi.mock('@/integrations/supabase/client.server',()=>({isSupabaseAdminConfigured:()=>false}))
vi.mock('@/lib/supabase-public.server',()=>({getPublicSupabase:()=>({from})}))
import { listProducts } from '@/lib/catalog.functions'
const cat='00000000-0000-4000-8000-000000000001'
beforeEach(()=>{
 calls.length=0;replies.length=0;from.mockReset()
 from.mockImplementation((table:string)=>{const c:Record<string,unknown>={table,filters:[]};calls.push(c)
  const q={select(columns:string,opts:unknown){c.columns=columns;c.options=opts;return q},eq(field:string,value:unknown){(c.filters as unknown[]).push([field,value]);return q},or(value:string){c.or=value;return q},order(){return q},range(a:number,b:number){c.range=[a,b];return q},then(ok:(response:unknown)=>unknown,bad:(e:unknown)=>unknown){return Promise.resolve(replies.shift()).then(ok,bad)}}
  return q
 })
})
describe('public listProducts recovery on the exact server handler',()=>{
 it('recovers out-of-range only via a filtered exact count, never an unfiltered or admin query',async()=>{
  replies.push({data:null,error:{code:'PGRST103'},count:null},{data:null,error:null,count:29})
  const result=await listProducts({data:{page:3,pageSize:24,publicOnly:false,search:'باراسيتامول 500',categoryId:cat}})
  expect(result).toEqual({items:[],total:29,page:3,pageSize:24})
  expect(calls).toHaveLength(2)
  expect(calls[0]).toMatchObject({table:'catalog_products',range:[48,71],filters:[['is_public',true],['status','approved'],['category_id',cat]]})
  expect(calls[1]).toMatchObject({table:'catalog_products',columns:'id',options:{count:'exact',head:true},filters:calls[0].filters,or:calls[0].or})
  expect(calls[1]).not.toHaveProperty('range')
 })
 it('does not report an empty catalogue when storage fails or exact count is absent',async()=>{
  replies.push({data:[],error:null,count:null})
  expect(await listProducts({data:{page:1,pageSize:24}})).toMatchObject({unavailable:true})
  replies.push({data:null,error:{code:'PGRST103'},count:null},{data:null,error:{code:'42501'},count:null})
  expect(await listProducts({data:{page:2,pageSize:24}})).toMatchObject({unavailable:true})
 })
 it('rejects huge public offsets before storage access',async()=>{
  await expect(async()=>listProducts({data:{page:10001,pageSize:24}})).rejects.toThrow()
  expect(from).not.toHaveBeenCalled()
 })
})
