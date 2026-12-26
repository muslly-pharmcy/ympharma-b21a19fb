import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { aiHealthSummary, recordAiCall, withAiTelemetry } from '@/lib/ai/observability.server'
import { planetaryStatus, recordModuleRun, withModuleTelemetry } from '@/lib/ai/runtime/telemetry.server'
const { from, insert, selectReceipt, single } = vi.hoisted(() => ({
  from: vi.fn(), insert: vi.fn(), selectReceipt: vi.fn(), single: vi.fn(),
}))
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from } }))
const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const call = { feature:'patient-chat', model:'gpt-5.6-terra', backend:'openai', ok:true, tokensIn:7, tokensOut:3 }
const secret = 'synthetic sensitive input: patient name / API secret'
beforeEach(() => {
  const chain = {select:selectReceipt, eq:()=>chain, gte:()=>chain, order:()=>chain, limit:()=>chain,
    then:(resolve:(s:unknown)=>unknown)=>Promise.resolve(resolve({data:null,error:{message:secret}}))}
  from.mockReset().mockReturnValue({...chain,insert})
  insert.mockReset().mockReturnValue({select:selectReceipt})
  selectReceipt.mockReset().mockImplementation((cols:string)=>cols==='id'?{single}:chain)
  single.mockReset().mockResolvedValue({data:{id},error:null})
  vi.spyOn(console,'warn').mockImplementation(()=>{})
})
afterEach(()=>vi.restoreAllMocks())

describe('legacy AI monitoring boundary',()=>{
  it('returns a held state, not failed global reads as real zero usage',async()=>{
    expect(await aiHealthSummary(24)).toEqual({disposition:'held_unverified_scope',windowHours:24,totals:null})
    expect(from).not.toHaveBeenCalled()
  })
  it('does not display cross-tenant planetary telemetry',async()=>{
    expect(await planetaryStatus()).toEqual({disposition:'held_unverified_scope',modules:null})
    expect(from).not.toHaveBeenCalled()
  })
  it('does not emit raw identifiers or arbitrary provider labels to global telemetry',async()=>{
    await recordAiCall({...call,feature:secret,model:secret,backend:secret,correlationId:secret})
    const row=insert.mock.calls[0]?.[0]
    expect(JSON.stringify(row)).not.toContain(secret)
    expect(row.meta).toMatchObject({feature:'unknown',model:'unknown',backend:null})
    expect(row.meta).not.toHaveProperty('correlation_id')
  })
  it('explicitly marks unknown usage rather than reporting a measured zero',async()=>{
    await recordAiCall({feature:'patient-chat',model:'gpt-5.6-terra',ok:true})
    expect(insert.mock.calls[0]?.[0].meta).toMatchObject({usage_known:false,tokens_in:null,tokens_out:null})
  })
  it('keeps real known zero usage distinct',async()=>{
    expect(await recordAiCall({...call,tokensIn:0,tokensOut:0})).toEqual({disposition:'recorded'})
    expect(insert.mock.calls[0]?.[0].meta).toMatchObject({usage_known:true,tokens_in:0,tokens_out:0})
  })
  it('does not store arbitrary module metadata including errors or correlation',async()=>{
    await recordModuleRun({moduleKey:'kernel',ok:false,meta:{surface:'chat-widget',error:secret,correlationId:secret,tools:[secret],authed:true}})
    expect(JSON.stringify(insert.mock.calls[0]?.[0])).not.toContain(secret)
    expect(insert.mock.calls[0]?.[0].meta).not.toHaveProperty('authed')
  })
  it('wrapper still returns original fallback without storing private error',async()=>{
    expect(await withModuleTelemetry('kernel',async()=>{throw new Error(secret)},()=>42)).toBe(42)
    await vi.waitFor(()=>expect(insert).toHaveBeenCalledOnce())
    expect(JSON.stringify(insert.mock.calls[0]?.[0])).not.toContain(secret)
  })
  it.each([{data:null,error:null},{data:null,error:{message:secret}},{data:{id:'bad'},error:null}])('uncertain write is not recorded: %j',async result=>{
    single.mockResolvedValue(result)
    expect(await recordAiCall(call)).toEqual({disposition:'unconfirmed'})
    expect(insert).toHaveBeenCalledOnce()
  })
  it('thrown write failure does not reveal details or alter underlying operation',async()=>{
    from.mockImplementation(()=>{throw new Error(secret)})
    expect(await recordAiCall(call)).toEqual({disposition:'unconfirmed'})
    expect(await withAiTelemetry(call,async()=>17)).toBe(17)
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(secret)
  })
})

import { getAiHealthForActor } from '@/lib/ai/ai-health-boundary.server'
import { LegacyAiHealthNotice } from '@/components/admin/LegacyAiHealthNotice'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
function actor(...receipts: {data:unknown,error:unknown}[]) {
  const rpc=vi.fn()
  for (const r of receipts) rpc.mockResolvedValueOnce(r)
  const actorFrom=vi.fn()
  return {context:{userId:'synthetic-user',supabase:{rpc,from:actorFrom}} as unknown as Parameters<typeof getAiHealthForActor>[0],rpc,actorFrom}
}
const allowed={data:true,error:null}, denied={data:false,error:null}
describe('authorized held status',()=>{
  it.each([[allowed],[denied,allowed]])('returns hold to authorized admin or owner [case %#]',async(...receipts)=>{
    const a=actor(...receipts)
    expect(await getAiHealthForActor(a.context,6)).toEqual({disposition:'held_unverified_scope',windowHours:6,totals:null})
    expect(a.rpc).toHaveBeenCalledTimes(receipts.length)
    expect(a.actorFrom).not.toHaveBeenCalled()
    expect(from).not.toHaveBeenCalled()
  })
  it.each([[denied,denied],[{data:null,error:{message:secret}}]])('fails closed on denied or unknown role [case %#]',async(...receipts)=>{
    const a=actor(...receipts)
    await expect(getAiHealthForActor(a.context,24)).rejects.toThrow()
    expect(a.actorFrom).not.toHaveBeenCalled()
    expect(from).not.toHaveBeenCalled()
  })
  it('does not expose stale or raw metrics in held UI',()=>{
    const data={disposition:'held_unverified_scope',windowHours:24,totals:null,providers:{secret}} as const
    const html=renderToStaticMarkup(createElement(LegacyAiHealthNotice,{data,isLoading:false,isError:false}))
    expect(html).toContain('عرض المؤشرات متوقف مؤقتًا')
    expect(html).not.toContain(secret)
    expect(html).not.toContain('لا توجد أعطال')
  })
  it('distinguishes loading and error from held',()=>{
    const loading=renderToStaticMarkup(createElement(LegacyAiHealthNotice,{isLoading:true,isError:false}))
    const error=renderToStaticMarkup(createElement(LegacyAiHealthNotice,{isLoading:false,isError:true}))
    expect(loading).toContain('جارٍ التحقق')
    expect(error).toContain('تعذّر التحقق')
    expect(error).not.toContain('عرض المؤشرات متوقف')
  })
  it.each([NaN,Infinity,-1,Number.MAX_SAFE_INTEGER+1,12.5])('does not store invalid counters %s',async n=>{
    await recordAiCall({...call,tokensIn:n,latencyMs:n})
    expect(insert.mock.calls[0]?.[0]).toMatchObject({latency_ms:null,budget_used:0,meta:{usage_known:false,tokens_in:null}})
  })
  it('preserves known telemetry and confirms receipt across a failure wrapper',async()=>{
    expect(await recordAiCall(call)).toEqual({disposition:'recorded'})
    expect(insert.mock.calls[0]?.[0]).toMatchObject({budget_used:10,runs:1,failures:0,meta:{usage_known:true,feature:'patient-chat',model:'gpt-5.6-terra',backend:'openai'}})
    const original=new Error(secret)
    await expect(withAiTelemetry(call,async()=>{throw original})).rejects.toBe(original)
    await vi.waitFor(()=>expect(insert).toHaveBeenCalledTimes(2))
    expect(JSON.stringify(insert.mock.calls[1]?.[0])).not.toContain(secret)
  })
})
