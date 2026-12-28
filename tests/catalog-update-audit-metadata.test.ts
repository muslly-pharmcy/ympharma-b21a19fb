import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/integrations/supabase/types'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fx = vi.hoisted(() => {
  const deny = vi.fn(async () => { throw Error('SYNTHETIC_OUTBOUND_DENIED') })
  vi.stubGlobal('fetch',deny)
  return { deny, createCaller: vi.fn(), adminFrom: vi.fn(), adminRpc: vi.fn() }
})
vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    let validate = (raw: unknown) => raw
    const builder = {
      validator(fn: (raw: unknown) => unknown) { validate = fn; return builder },
      handler(rpc: (args: {data: unknown}) => unknown, server?: (args: {data: unknown}) => unknown) {
        const execute = async (args: {data: unknown}) => (server ?? rpc)({ data: validate(args.data) })
        return Object.assign(execute, { __executeServer: execute })
      },
    }
    return builder
  },
}))
vi.mock('@tanstack/react-start/server-rpc', () => ({ createServerRpc: (_meta: unknown, fn: unknown) => fn }))
vi.mock('@tanstack/react-start/server', () => ({
  getRequest: () => ({ headers: new Headers() }),
  getRequestHeader: () => 'Bearer synthetic.caller.token',
}))
vi.mock('@/lib/supabase-user.server', () => ({ createCallerSupabaseClient: fx.createCaller }))
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: fx.adminFrom, rpc: fx.adminRpc } }))
vi.mock('@/lib/backend/admin.server', () => ({ supabaseAdmin: { from: fx.adminFrom, rpc: fx.adminRpc } }))
const provider = await vi.importActual<Record<string, unknown>>('../src/lib/catalog.mutations.functions.ts?tss-serverfn-split')
const handler = provider.updateProduct_createServerFn_handler ?? provider.updateProduct
if (typeof handler !== 'function') throw Error('Missing actual update handler')
const updateProduct = handler as (args:{data:unknown})=>Promise<unknown>

const id='11111111-1111-4111-8111-111111111111'
const org='22222222-2222-4222-8222-222222222222'
const user='33333333-3333-4333-8333-333333333333'
const other='44444444-4444-4444-8444-444444444444'
const category='55555555-5555-4555-8555-555555555555'
const raw='SYNTHETIC_PRIVATE_DESCRIPTION_MARKER'
const free='SYNTHETIC_PRIVATE_FREEFORM_MARKER'
const corr='synthetic-correlation'
const idempotencyKey='synthetic-idem-123'
type Trace={path:string,method:string,body?:Record<string,unknown>,url:URL}
const trace:Trace[]=[]
let existingOrg=org
let actorRole='owner'
let updateError=false
let replay=false
function addr(input: RequestInfo|URL) {
  return new URL(typeof input==='string'||input instanceof URL?input:input.url)
}
const callerTransport:typeof fetch=async(input,init)=>{
  const url=addr(input)
  const method=init?.method??'GET'
  if(url.origin!=='https://caller.synthetic.invalid'||method!=='GET') throw Error('Unexpected synthetic caller request')
  trace.push({path:url.pathname,method,url})
  if(url.pathname==='/auth/v1/user') return Response.json({id:user,is_anonymous:false,aud:'authenticated',app_metadata:{},user_metadata:{}})
  if(url.pathname.endsWith('/organization_members')) return Response.json([{organization_id:org,role:actorRole,branch_scope:[]}])
  if(url.pathname.endsWith('/user_roles')) return Response.json([])
  throw Error('Unexpected synthetic caller path')
}
const adminTransport:typeof fetch=async(input,init)=>{
  const url=addr(input)
  const method=init?.method??'GET'
  if(url.origin!=='https://admin.synthetic.invalid') throw Error('Unexpected synthetic admin origin')
  const body=init?.body?JSON.parse(String(init.body)) as Record<string,unknown>:undefined
  trace.push({path:url.pathname,method,url,body})
  if(url.pathname.endsWith('/catalog_products')&&method==='GET') return Response.json({organization_id:existingOrg})
  if(url.pathname.endsWith('/catalog_products')&&method==='PATCH') {
    if(updateError) return Response.json({message:'synthetic write failure',code:'42501'},{status:403})
    return new Response(null,{status:204})
  }
  if(url.pathname==='/rest/v1/rpc/emit_domain_event'&&method==='POST') return Response.json(id)
  if(url.pathname.endsWith('/audit_events')&&method==='POST') return new Response(null,{status:201})
  if(url.pathname.endsWith('/inventory_idempotency')&&method==='GET') return Response.json(replay?[{response:{id,correlationId:corr}}]:[])
  if(url.pathname.endsWith('/inventory_idempotency')&&method==='POST') return new Response(null,{status:201})
  throw Error('Unexpected synthetic admin table or operation')
}
function caller() {
  return createClient<Database>('https://caller.synthetic.invalid','synthetic-only',{
    global:{fetch:callerTransport,headers:{Authorization:'Bearer synthetic.caller.token'}},
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  })
}
function admin() {
  return createClient<Database>('https://admin.synthetic.invalid','synthetic-admin-only',{
    global:{fetch:adminTransport},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  })
}
const event=()=>trace.find(x=>x.path==='/rest/v1/rpc/emit_domain_event')?.body
const audit=()=>trace.find(x=>x.path.endsWith('/audit_events'))?.body
const written=()=>trace.find(x=>x.path.endsWith('/catalog_products')&&x.method==='PATCH')
function metadata(fields:string[]) {
  return {patched_fields:fields,patch_field_count:fields.length,description_included:fields.includes('description_ar')}
}
function expectMetadata(fields:string[]) {
  expect(event()).toMatchObject({p_event_type:'ProductUpdated',p_source:'catalog-mutations',p_priority:'normal',p_correlation_id:corr})
  expect(event()?.p_payload).toEqual({product_id:id,organization_id:org,...metadata(fields)})
  expect(audit()).toMatchObject({action:'catalog.product.update',resource_type:'catalog_product',resource_id:id,actor_user_id:user,organization_id:org})
  expect(audit()?.payload).toEqual(metadata(fields))
  for(const value of [raw,free]) {
    expect(JSON.stringify(event())).not.toContain(value)
    expect(JSON.stringify(audit())).not.toContain(value)
  }
}
beforeEach(()=>{
  vi.clearAllMocks();trace.length=0;existingOrg=org;actorRole='owner';updateError=false;replay=false
  fx.createCaller.mockImplementation(caller)
  const client=admin()
  fx.adminFrom.mockImplementation(client.from.bind(client))
  fx.adminRpc.mockImplementation(client.rpc.bind(client))
})
afterEach(()=>expect(fx.deny).not.toHaveBeenCalled())
afterAll(()=>vi.unstubAllGlobals())

describe('catalog update audit payload: actual handler, session, audit, SDK synthetic transport',()=>{
  it('writes actual freeform prose only to catalog row; metadata-only event and audit',async()=>{
    const patch={description_ar:raw,name_ar:free,brand:free,category_id:category,strength:free}
    const result=await updateProduct({data:{id,patch,correlationId:corr}})
    expect(result).toEqual({id,correlationId:corr})
    expect(written()?.body).toEqual(patch)
    expect(written()?.url.searchParams.get('id')).toBe('eq.'+id)
    expectMetadata(['name_ar','category_id','brand','strength','description_ar'])
    expect(trace.filter(x=>x.method==='PATCH')).toHaveLength(1)
  })
  it('records null description as included without copying null values or inventing a change comparison',async()=>{
    await updateProduct({data:{id,patch:{description_ar:null,name_en:null},correlationId:corr}})
    expect(written()?.body).toEqual({description_ar:null,name_en:null})
    expectMetadata(['name_en','description_ar'])
  })
  it('excludes omitted and undefined fields and arbitrary unknown fields',async()=>{
    await updateProduct({data:{id,patch:{manufacturer:free,description_ar:undefined,description_en:raw,metadata:{description_ar:raw},unknown:raw},correlationId:corr}})
    expect(written()?.body).toEqual({manufacturer:free})
    expectMetadata(['manufacturer'])
  })
  it('retains bounded field names regardless supplied field order, with no values',async()=>{
    await updateProduct({data:{id,patch:{dosage_form:free,name_en:free,name_ar:free,brand:free},correlationId:corr}})
    expectMetadata(['name_ar','name_en','brand','dosage_form'])
  })
  it('keeps normal idempotency receipt metadata-only and avoids re-emission on replay',async()=>{
    await updateProduct({data:{id,patch:{description_ar:raw},idempotencyKey,correlationId:corr}})
    expectMetadata(['description_ar'])
    const idempotency=trace.find(x=>x.path.endsWith('/inventory_idempotency')&&x.method==='POST')?.body
    expect(idempotency).toMatchObject({key:idempotencyKey,actor_id:user,command:'updateProduct',response:{id,correlationId:corr}})
    expect(JSON.stringify(idempotency)).not.toContain(raw)
    trace.length=0;replay=true
    expect(await updateProduct({data:{id,patch:{description_ar:raw},idempotencyKey,correlationId:corr}})).toEqual({id,correlationId:corr})
    expect(written()).toBeUndefined();expect(event()).toBeUndefined();expect(audit()).toBeUndefined()
  })
  it('cross-org and insufficient permission do not emit audit or mutation',async()=>{
    existingOrg=other
    await expect(updateProduct({data:{id,patch:{description_ar:raw},correlationId:corr}})).rejects.toThrow('Forbidden: cross-org update')
    expect(written()).toBeUndefined();expect(event()).toBeUndefined();expect(audit()).toBeUndefined()
    actorRole='customer';trace.length=0
    await expect(updateProduct({data:{id,patch:{description_ar:raw},correlationId:corr}})).rejects.toThrow('Missing permission: catalog.write')
    expect(trace.every(x=>x.url.origin==='https://caller.synthetic.invalid')).toBe(true)
  })
  it('failed actual update emits no successful event or audit',async()=>{
    updateError=true
    await expect(updateProduct({data:{id,patch:{description_ar:raw},correlationId:corr}})).rejects.toThrow('synthetic write failure')
    expect(written()?.body).toEqual({description_ar:raw})
    expect(event()).toBeUndefined();expect(audit()).toBeUndefined()
  })
})
