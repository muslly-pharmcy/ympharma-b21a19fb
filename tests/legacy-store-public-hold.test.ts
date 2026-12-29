import {createClient} from '@supabase/supabase-js'
import {readFileSync} from 'node:fs'
import {beforeEach,afterEach,afterAll,describe,it,expect,vi} from 'vitest'
const fx=vi.hoisted(()=>{
  const deny=vi.fn(async()=>{throw Error('SYNTHETIC_EGRESS_DENIED')})
  vi.stubGlobal('fetch',deny)
  return {deny,publicClient:vi.fn(),headers:vi.fn(),caller:null as unknown}
})
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{
  let validate=(v:unknown)=>v
  const b={
    middleware(){return b},
    validator(fn:(v:unknown)=>unknown){validate=fn;return b},
    handler(fn:(a:{data:unknown;context:unknown})=>unknown,server?:(a:{data:unknown;context:unknown})=>unknown){
      const execute=async(a:{data?:unknown})=>(server??fn)({data:validate(a?.data),context:{supabase:fx.caller}})
      return Object.assign(execute,{__executeServer:execute})
    },
  };return b
}}))
vi.mock('@tanstack/react-start/server-rpc',()=>({createServerRpc:(_meta:unknown,fn:unknown)=>fn}))
vi.mock('@tanstack/react-start/server',()=>({setResponseHeader:fx.headers}))
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}))
vi.mock('@/lib/supabase-public.server',()=>({getPublicSupabase:fx.publicClient}))
const module=await vi.importActual<Record<string,unknown>>('../src/lib/store.functions.ts?tss-serverfn-split')
function actual(name:string){const f=module[name+'_createServerFn_handler']??module[name];if(typeof f!=='function')throw Error('missing actual handler');return f as (a?:{data?:unknown})=>Promise<unknown>}
const search=actual('searchStoreProducts'),detail=actual('getStoreProductByCode'),suppliers=actual('getUniqueSuppliers')
const id='11111111-1111-4111-8111-111111111111'
const identity={id,name_ar:'Synthetic',name_en:null,store_code:'SYNTH-CODE',barcode:'SYNTH-123',brand:null,pack_unit:'box',strength:'5',dosage_form:'tablet',image_url:null,requires_prescription:false,status:'approved',is_public:true}
const privateMarker='SYNTHETIC_PRIVATE_MARKER'
let responseRows:unknown[], count:string, fail:boolean
const calls:URL[]=[]
const publicTransport:typeof fetch=async(input)=>{
  const u=new URL(String(input));calls.push(u)
  if(u.origin!=='https://public.synthetic.invalid'||u.pathname!=='/rest/v1/catalog_products')throw Error('unexpected synthetic catalog route')
  if(fail)return Response.json({message:privateMarker,code:'42501'},{status:403})
  return Response.json(responseRows,{headers:{'Content-Range':count}})
}
const callerTransport:typeof fetch=async(input)=>{
  const u=new URL(String(input));calls.push(u)
  if(u.origin!=='https://caller.synthetic.invalid'||u.pathname!=='/rest/v1/store_products')throw Error('unexpected legacy caller route')
  return Response.json([{...identity,name:'Synthetic',supplier_name_text:privateMarker,price:123,stock_balance:5}],{headers:{'Content-Range':'0-0/1'}})
}
beforeEach(()=>{
  calls.length=0;vi.clearAllMocks();responseRows=[identity];count='0-0/1';fail=false
  fx.publicClient.mockReturnValue(createClient('https://public.synthetic.invalid','synthetic-public-only',{global:{fetch:publicTransport},auth:{persistSession:false,autoRefreshToken:false}}))
  fx.caller=createClient('https://caller.synthetic.invalid','synthetic-caller-only',{global:{fetch:callerTransport},auth:{persistSession:false,autoRefreshToken:false}})
})
afterEach(()=>expect(fx.deny).not.toHaveBeenCalled())
afterAll(()=>vi.unstubAllGlobals())
describe('legacy store actual handler and SDK synthetic transport',()=>{
 it('lists only approved public identity and redacts unexpected private fields',async()=>{
   responseRows=[{...identity,description_ar:privateMarker,supplier_name_text:privateMarker,price:123,stock_balance:500}]
   const result=await search({data:{query:'SYNTH',sort:'name_asc',page:1,limit:20}}) as {items:unknown[];total:number}
   expect(calls).toHaveLength(1);expect(calls[0].origin).toBe('https://public.synthetic.invalid')
   const q=calls[0].searchParams
   expect(q.get('is_public')).toBe('eq.true');expect(q.get('status')).toBe('eq.approved')
   expect(q.get('select')).not.toMatch(/description|supplier|price|stock|metadata/)
   expect(q.get('order')).toBe('name_ar.asc,id.asc')
   expect(result.total).toBe(1)
   expect(result.items[0]).toMatchObject({id,price:null,supplier_name_text:null,stock_balance:null})
   expect(JSON.stringify(result)).not.toContain(privateMarker)
   expect(fx.headers).toHaveBeenCalledWith('Cache-Control','private, no-store')
 })
 it.each([{supplier:'secret'},{sort:'stock_desc'},{sort:'price_asc'},{sort:'price_desc'}])('holds obsolete scope/price/supplier controls before querying %o',async data=>{
   await expect(search({data})).rejects.toThrow('تأكيد من الصيدلية');expect(calls).toHaveLength(0)
 })
 it('legacy supplier endpoint is explicitly held, not fabricated empty',async()=>{
   await expect(suppliers({})).rejects.toThrow('تأكيد من الصيدلية');expect(calls).toHaveLength(0)
 })
 it('missing counts and malformed/nonpublic rows fail closed',async()=>{
   count='*/*';await expect(search({data:{}})).rejects.toThrow('تعذّر')
   count='0-0/1';responseRows=[{...identity,status:'draft'}];await expect(search({data:{}})).rejects.toThrow('تعذّر')
   responseRows=[{...identity,requires_prescription:null}];await expect(search({data:{}})).rejects.toThrow('تعذّر')
   fail=true;await expect(search({data:{}})).rejects.toThrow('تعذّر')
 })
 it('holds a partial or duplicate result rather than misleading pagination',async()=>{
   count='0-0/2';await expect(search({data:{}})).rejects.toThrow('تعذّر')
   responseRows=[identity,identity];await expect(search({data:{}})).rejects.toThrow('تعذّر')
 })
 it('only exact approved public code identities can be returned; duplicate code is held',async()=>{
   const result=await detail({data:{code:identity.store_code}})
   expect(result).toMatchObject({id,price:null,stock_balance:null,supplier_name_text:null})
   expect(calls[0].searchParams.get('store_code')).toBe('eq.'+identity.store_code)
   expect(calls[0].searchParams.get('limit')).toBe('2')
   responseRows=[identity,{...identity,id:'22222222-2222-4222-8222-222222222222'}]
   await expect(detail({data:{code:identity.store_code}})).rejects.toThrow('تعذّر')
   responseRows=[{...identity,store_code:'OTHER'}]
   await expect(detail({data:{code:identity.store_code}})).rejects.toThrow('تعذّر')
   responseRows=[];expect(await detail({data:{code:identity.store_code}})).toBeNull()
 })
 it('route keeps canonical inquiry flow and no old stock cache/cart mutations',()=>{
   const list=readFileSync('src/routes/_authenticated/store.tsx','utf8')
   const card=readFileSync('src/routes/_authenticated/store.$code.tsx','utf8')
   expect(list).toContain("redirect({to:'/shop'})")
   expect(card).toContain("legacy-store-public-identity-v1")
   expect(card).toContain('to="/product/$productId"')
   expect(card).not.toMatch(/stock_balance|supplier_name_text|addToCart|placeholderData|24 \* 60/)
 })
})
