import { afterEach,afterAll,describe,expect,it,vi } from 'vitest'
import {readFileSync} from 'node:fs'
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const b={middleware:()=>b,validator:()=>b,handler:(fn:unknown)=>fn};return b}}))
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:()=>{}}))
import {searchStoreProducts,getStoreProductByCode} from '@/lib/store.functions'
const rows=[{id:'a',name:'synthetic A',stock_balance:0},{id:'b',name:'synthetic B',stock_balance:5},{id:'c',name:'synthetic C',stock_balance:null}]
const calls:{selects:string[];orders:string[]}={selects:[],orders:[]}
const context={supabase:{from:(table:string)=>{
 if(table!=='store_products')throw Error('unexpected synthetic table')
 const b={select:(fields:string)=>{calls.selects.push(fields);return b},order:(field:string)=>{calls.orders.push(field);return b},eq:()=>b,range:()=>b,maybeSingle:async()=>({data:rows[1],error:null}),then:(resolve:(x:unknown)=>unknown)=>Promise.resolve(resolve({data:rows,count:rows.length,error:null}))}
 return b
}}}
const outbound=vi.fn(()=>{throw Error('SYNTHETIC_NETWORK_DENIED')});vi.stubGlobal('fetch',outbound)
afterEach(()=>{expect(outbound).not.toHaveBeenCalled();calls.selects=[];calls.orders=[];vi.clearAllMocks()});afterAll(()=>vi.unstubAllGlobals())
const search=searchStoreProducts as unknown as (x:unknown)=>Promise<{items:Array<{stock_balance:number|null;availability_status?:string}>;total:number}>
const detail=getStoreProductByCode as unknown as (x:unknown)=>Promise<{stock_balance:number|null;availability_status?:string}>
describe('Unverified store availability stays unknown',()=>{
 it('does not turn either positive or zero physical balance into sellable availability',async()=>{
  const r=await search({data:{page:1,limit:20,sort:'name_asc'},context})
  expect(r.total).toBe(3);expect(r.items.map(x=>x.stock_balance)).toEqual([null,null,null])
  expect(r.items.every(x=>x.availability_status==='requires_confirmation')).toBe(true)
  expect(calls.selects.every(x=>!x.includes('stock_balance'))).toBe(true)
 })
 it('detail returns the same unknown status, not a numeric balance',async()=>{
  expect(await detail({data:{code:'synthetic'},context})).toMatchObject({stock_balance:null,availability_status:'requires_confirmation'})
 })
 it('legacy stock sort safely falls back to deterministic name sort',async()=>{
  await search({data:{page:1,limit:20,sort:'stock_desc'},context});expect(calls.orders).not.toContain('stock_balance');expect(calls.orders).toContain('name_ar')
 })
 it('unverified legacy UI does not claim in/out of stock or initiate cart purchase',()=>{
  const list=readFileSync('src/routes/_authenticated/store.tsx','utf8')
  const one=readFileSync('src/routes/_authenticated/store.$code.tsx','utf8')
  for(const src of [list,one]){expect(src).not.toContain('Number(item.stock_balance');expect(src).toContain('STORE_AVAILABILITY_LABEL')}
  expect(one).not.toContain('addToCart')
 })
})
