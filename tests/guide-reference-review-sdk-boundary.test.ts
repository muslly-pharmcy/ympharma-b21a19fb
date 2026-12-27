import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../src/integrations/supabase/types'
import { beforeEach,afterEach,describe,expect,it,vi } from 'vitest'

type FixtureContext={supabase:SupabaseClient<Database>;userId:string}
type FixtureRequest={data?:unknown;context:FixtureContext}
type FixtureHandler=(args:FixtureRequest)=>unknown
type FixtureMiddleware=(args:{context:FixtureContext;next:()=>unknown})=>unknown
type FixtureServerFunction=(...args:never[])=>Promise<unknown>
const { headers }=vi.hoisted(()=>({headers:vi.fn()}))
// Execute actual validators/handlers and the actual Supabase SDK against a synthetic
// fetch transport. Only the TanStack request binding/auth middleware is substituted.
vi.mock('@tanstack/react-start',()=>({
  createMiddleware:()=>({server:(fn:unknown)=>fn}),
  createServerFn:()=> {
    const middleware:FixtureMiddleware[]=[]
    let validator=(value:unknown)=>value
    const builder={
      middleware:(chain:FixtureMiddleware[])=>{middleware.push(...chain);return builder},
      validator:(fn:(value:unknown)=>unknown)=>{validator=fn;return builder},
      handler:(rpcOrHandler:FixtureHandler,providerHandler?:FixtureHandler)=>{
        // The actual TanStack compiler emits .handler(extractedRpc, serverHandler)
        // for provider modules. Raw-source unit runners pass just serverHandler.
        const handler=providerHandler??rpcOrHandler
        const execute=async({data,context}:FixtureRequest)=>{
          const parsed=validator(data)
          const run=(i:number):unknown =>i===middleware.length?handler({data:parsed,context}):middleware[i]!({context,next:()=>run(i+1)})
          return run(0)
        }
        return Object.assign(execute,{__executeServer:execute})
      },
    }
    return builder
  },
}))
vi.mock('@tanstack/react-start/server',()=>({getRequest:()=>undefined,getRequestHeader:()=>undefined,setResponseHeader:headers,setResponseHeaders:headers}))
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:({next}:{next:()=>unknown})=>next()}))
vi.mock('@/lib/supabase-user.server',()=>({createCallerSupabaseClient:()=>{throw new Error('No external auth client permitted')}}))

// In CI the Vite/TanStack compiler exports RPC callers in the unsplit file;
// execute the real provider-side implementation, not the SSR network thunk.
// In a standalone unit runner without that compiler, the same module query
// exposes the raw functions, so the one-argument fixture above still applies.
type GuideFunctions=typeof import('../src/lib/guide-reference-review.functions')
type GuideServerName='readGuideReferenceReview'|'readGuideReferenceSummary'|'readGuideReferenceScope'
const provider=await vi.importActual<Record<string,unknown>>('../src/lib/guide-reference-review.functions.ts?tss-serverfn-split')
function serverProvider<K extends GuideServerName>(name:K):GuideFunctions[K] {
  const candidate=provider[name+'_createServerFn_handler']??provider[name]
  if(typeof candidate!=='function') throw new Error('Guide server provider export missing: '+name)
  return candidate as GuideFunctions[K]
}
const readGuideReferenceReview=serverProvider('readGuideReferenceReview')
const readGuideReferenceSummary=serverProvider('readGuideReferenceSummary')
const readGuideReferenceScope=serverProvider('readGuideReferenceScope')

const counters={total:4,invalid_name:1,new_reference_only:2,review_name_or_conflicting_fields:1,exact_reference_fields_review:0,available_reference:2,missing_or_nonpositive:1,conflict:1,verified_identity:0,auto_publish:0}
type Key=keyof typeof counters
type Options={organization:string,role:string,appRoles:string[],branch_scope:unknown,permission:boolean,membership:boolean,permissionError?:boolean,revokeAfterRows?:boolean,expected:number,counts:typeof counters,missingCount?:Key,headError?:Key}
const defaults:Options={organization:'synthetic-org-a',role:'manager',appRoles:[],branch_scope:[],permission:true,membership:true,expected:4,counts:counters}
function wire(overrides:Partial<Options>={}) {
  const opt={...defaults,...overrides}
  const observed:Array<{method:string,url:URL,headers:Headers,body?:unknown}>=[]
  const userId='synthetic-user-a'
  const fixtureFetch:typeof fetch=async(input,init)=>{
    const url=new URL(typeof input==='string'||input instanceof URL?input:input.url)
    if(url.origin!=='https://synthetic.invalid') throw new Error('Outbound rejected')
    const method=init?.method??(input instanceof Request?input.method:'GET')
    const headers=new Headers(init?.headers)
    const body=init?.body?JSON.parse(String(init.body)):undefined
    observed.push({method,url,headers,body})
    const json=(data:unknown,status=200,h:HeadersInit={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json',...Object.fromEntries(new Headers(h))}})
    if(url.pathname.endsWith('/organization_members')) {
      expect(url.searchParams.get('user_id')).toBe('eq.'+userId)
      expect(url.searchParams.get('status')).toBe('eq.active')
      return json(opt.membership?[{organization_id:opt.organization,role:opt.role,branch_scope:opt.branch_scope}]:[])
    }
    if(url.pathname.endsWith('/user_roles')) return json(opt.appRoles.map(role=>({role})))
    if(url.pathname.endsWith('/rpc/has_org_permission')) {
      expect(body).toMatchObject({_user_id:userId,_org_id:opt.organization,_permission:'catalog.read'})
      return opt.permissionError?json({code:'XX000',message:'synthetic permission error'},500):json(opt.permission)
    }
    if(url.pathname.endsWith('/guide_reference_import_batches')) {
      expect(url.searchParams.get('organization_id')).toBe('eq.'+opt.organization)
      expect(url.searchParams.get('state')).toBe('eq.review_ready')
      return json([{id:'batch-'+opt.organization,source_retrieved_on:'synthetic',expected_rows:opt.expected,sealed_at:'synthetic'}])
    }
    if(url.pathname.endsWith('/guide_reference_import_rows')) {
      expect(url.searchParams.get('organization_id')).toBe('eq.'+opt.organization)
      expect(url.searchParams.get('batch_id')).toBe('eq.batch-'+opt.organization)
      expect(url.searchParams.get('select')).not.toContain('raw_source')
      expect(headers.get('prefer')).toContain('count=exact')
      if(method==='HEAD') {
        expect(url.searchParams.get('select')).toBe('source_id')
        let key:Key='total'
        for(const field of ['decision','price_status'] as const) if(url.searchParams.get(field)) key=url.searchParams.get(field)!.slice(3) as Key
        for(const flag of ['verified_identity','auto_publish'] as const) if(url.searchParams.get(flag)) key=flag
        if(opt.headError===key) return new Response(null,{status:500})
        const range:HeadersInit=opt.missingCount===key?{}:{'content-range':'*/'+opt.counts[key]}
        return new Response(null,{status:200,headers:range})
      }
      expect(method).toBe('GET')
      if(opt.revokeAfterRows) opt.permission=false
      return json([{source_id:1,name:'Synthetic reference',price_status:'missing_or_nonpositive',decision:'new_reference_only'}],200,{'content-range':'0-0/1'})
    }
    throw new Error('Unexpected synthetic endpoint '+url.pathname)
  }
  const supabase=createClient<Database>('https://synthetic.invalid','synthetic-only',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:fixtureFetch}})
  const context={supabase,userId}
  // Only this synthetic adapter supplies middleware context directly. Keep each
  // actual server function's inferred response type in the fixture.
  const call=<F extends FixtureServerFunction>(fn:F,data?:unknown):ReturnType<F>=>
    (fn as unknown as (args:FixtureRequest)=>ReturnType<F>)({data,context})
  return {opt,observed,context,call}
}
describe('guide review real SDK synthetic wire boundary',()=>{
  beforeEach(()=>{headers.mockReset();vi.stubGlobal('fetch',vi.fn(()=>Promise.reject(new Error('No outbound allowed'))))})
  afterEach(()=>{expect(globalThis.fetch).not.toHaveBeenCalled();vi.unstubAllGlobals()})
  it('validates actual permission then uses ten scoped HEAD counts before returning a list',async()=>{
    const f=wire()
    const result=await f.call(readGuideReferenceReview,{decision:'invalid_name',availability:'conflict',page:1})
    const heads=f.observed.filter(x=>x.method==='HEAD')
    expect(heads).toHaveLength(10)
    const rowReads=f.observed.filter(x=>x.url.pathname.endsWith('/guide_reference_import_rows')&&x.method==='GET')
    expect(rowReads).toHaveLength(1)
    expect(f.observed.indexOf(rowReads[0]!)).toBeGreaterThan(f.observed.indexOf(heads[heads.length-1]!))
    expect(result.summary).toEqual(counters)
    expect(result.rows[0].name).toBe('Synthetic reference')
    expect(JSON.stringify(result)).not.toContain('raw_source')
    expect(headers.mock.calls.flat(Infinity).join(' ')).toContain('no-store')
  })
  it.each([{role:'pharmacist',appRoles:['admin']},{membership:false},{branch_scope:null},{organization:''},{permission:false},{permissionError:true}])('fails closed for invalid/missing role or permission %s',async(overrides)=>{
    const f=wire(overrides)
    await expect(f.call(readGuideReferenceReview,{})).rejects.toThrow()
    expect(f.observed.some(x=>x.url.pathname.includes('guide_reference_import_'))).toBe(false)
    expect(headers.mock.calls.flat(Infinity).join(' ')).toContain('no-store')
  })
  it('revalidates actual dynamic permission and rotates opaque scope on same-user org or role change',async()=>{
    const f=wire()
    const a=await f.call(readGuideReferenceScope)
    f.opt.organization='synthetic-org-b'
    const b=await f.call(readGuideReferenceScope)
    f.opt.role='owner'
    const c=await f.call(readGuideReferenceScope)
    expect(a.scopeKey).not.toBe(b.scopeKey)
    expect(b.scopeKey).not.toBe(c.scopeKey)
    expect(JSON.stringify([a,b,c])).not.toMatch(/synthetic-org|synthetic-user|owner|manager/)
    f.opt.permission=false
    await expect(f.call(readGuideReferenceScope)).rejects.toThrow()
  })
  it.each([
    [{missingCount:'total'},'COUNT_UNAVAILABLE'],
    [{headError:'total'},'COUNT_UNAVAILABLE'],
    [{expected:5},'EXPECTED_ROWS_MISMATCH'],
    [{expected:0},'EXPECTED_ROWS_MISMATCH'],
    [{expected:undefined as never},'EXPECTED_ROWS_MISMATCH'],
    [{counts:{...counters,verified_identity:1}},'NON_REFERENCE_FLAGS'],
    [{counts:{...counters,auto_publish:1}},'NON_REFERENCE_FLAGS'],
  ] as const)('quarantines anomaly %s',async(overrides,code)=>{
    const f=wire(overrides)
    const result=await f.call(readGuideReferenceReview,{})
    expect(result.anomaly).toBe(code)
    expect(result.rows).toEqual([])
    expect(result.summary).toBeNull()
    expect(f.observed.some(x=>x.method==='GET'&&x.url.pathname.endsWith('/guide_reference_import_rows'))).toBe(false)
    const summary=await f.call(readGuideReferenceSummary)
    expect(summary.anomaly).toBe(code)
    expect(summary.summary).toBeNull()
  })
  it('denies returned row payload when same-user permission is revoked during the read',async()=>{
    const f=wire({revokeAfterRows:true})
    await expect(f.call(readGuideReferenceReview,{})).rejects.toThrow()
    expect(f.observed.some(x=>x.method==='GET'&&x.url.pathname.endsWith('/guide_reference_import_rows'))).toBe(true)
    expect(f.observed.filter(x=>x.url.pathname.endsWith('/rpc/has_org_permission'))).toHaveLength(2)
  })
  it('rejects caller-supplied tenant or batch coordinates before reading guide data',async()=>{
    const f=wire()
    await expect(f.call(readGuideReferenceReview,{organizationId:'injected-org'})).rejects.toThrow()
    expect(f.observed).toHaveLength(0)
  })
})
