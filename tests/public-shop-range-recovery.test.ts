import {beforeEach,describe,expect,it,vi} from 'vitest'
const {from,calls,replies}=vi.hoisted(()=>({from:vi.fn(),calls:[] as Array<Record<string,unknown>>,replies:[] as unknown[]}))
import { listProductsInputSchema } from '@/domain/catalog/schemas'
import { fetchPublicCatalogPage } from '@/lib/public-catalog-list.server'
import type { getPublicSupabase } from '@/lib/supabase-public.server'
const listProducts = (args:{data:unknown})=>fetchPublicCatalogPage({from} as unknown as ReturnType<typeof getPublicSupabase>,args.data,'id')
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
  expect(result).toEqual({rows:[],total:29})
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
  expect(listProductsInputSchema.safeParse({page:10001,pageSize:24}).success).toBe(false)
  await expect(async()=>listProducts({data:{page:10001,pageSize:24}})).rejects.toThrow()
  expect(from).not.toHaveBeenCalled()
 })
})
