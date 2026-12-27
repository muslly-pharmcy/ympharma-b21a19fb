import {beforeEach,afterEach,describe,expect,it,vi} from 'vitest'
const {recordAiCall}=vi.hoisted(()=>({recordAiCall:vi.fn()}))
vi.mock('@/lib/ai/observability.server',()=>({recordAiCall}))
import {callOpenAi} from '@/lib/ai/provider.server'
const opts={model:'synthetic-model',input:[{role:'user',content:'synthetic fixture only'}],correlationId:'qa-transport',maxRetries:0}
const usage={input_tokens:4,output_tokens:3,total_tokens:7}
const completed=(overrides:Record<string,unknown>={})=>({type:'response.completed',response:{status:'completed',model:'synthetic-model',output:[],usage,...overrides}})
const delta={type:'response.output_text.delta',delta:'partial'}
const sse=(events:unknown[],crlf=false)=>new Response(events.map(e=>'data: '+JSON.stringify(e)+(crlf?'\r\n\r\n':'\n\n')).join(''),{headers:{'Content-Type':'text/event-stream'}})
describe('Responses transport completion and explicit backend policy',()=>{
 let f:ReturnType<typeof vi.fn>
 beforeEach(()=>{vi.resetAllMocks();vi.stubEnv('OPENAI_API_KEY','synthetic-direct');vi.stubEnv('LOVABLE_API_KEY','synthetic-gateway');vi.stubEnv('AI_RESPONSES_BACKEND_POLICY','');f=vi.fn();vi.stubGlobal('fetch',f)})
 afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs()})
 it('rejects partial EOF without treating zero tokens as success',async()=>{
  f.mockResolvedValue(sse([delta]));await expect(callOpenAi(opts)).rejects.toMatchObject({klass:'upstream'});expect(f).toHaveBeenCalledTimes(1);expect(recordAiCall).not.toHaveBeenCalledWith(expect.objectContaining({ok:true}))
 })
 it.each(['response.failed','response.incomplete','error'])('rejects terminal %s after text with no replay',async(type)=>{
  f.mockResolvedValue(sse([delta,{type,error:{code:'credit_balance_exhausted',message:'synthetic error'}}]));await expect(callOpenAi(opts)).rejects.toMatchObject({klass:'upstream'});expect(f).toHaveBeenCalledTimes(1)
 })
 it.each([undefined,null,{input_tokens:4,output_tokens:3,total_tokens:8},{input_tokens:-1,output_tokens:3,total_tokens:2}])('rejects missing or inconsistent usage',async(u)=>{
  f.mockResolvedValue(sse([completed({usage:u})]));await expect(callOpenAi(opts)).rejects.toMatchObject({klass:'upstream'});expect(f).toHaveBeenCalledTimes(1)
 })
 it('rejects completed event with noncompleted status',async()=>{
  f.mockResolvedValue(sse([completed({status:'incomplete'})]));await expect(callOpenAi(opts)).rejects.toMatchObject({klass:'upstream'})
 })
 it('accepts complete stream with CRLF framing and exact usage',async()=>{
  f.mockResolvedValue(sse([delta,completed()],true));expect(await callOpenAi(opts)).toMatchObject({text:'partial',usage:{input:4,output:3,total:7},backend:'openai'})
 })
 it('locks direct-only policy and does not send to managed gateway on rejection',async()=>{
  vi.stubEnv('AI_RESPONSES_BACKEND_POLICY','openai-only');f.mockImplementation(async()=>new Response('denied',{status:401}));await expect(callOpenAi(opts)).rejects.toMatchObject({klass:'unauthorized'});expect(f).toHaveBeenCalledTimes(1);expect(String(f.mock.calls[0][0])).toBe('https://api.openai.com/v1/responses')
 })
 it('rejects invalid explicit config and conflicting caller preference without dispatch',async()=>{
  vi.stubEnv('AI_RESPONSES_BACKEND_POLICY','unknown');await expect(callOpenAi(opts)).rejects.toMatchObject({klass:'invalid_request'});expect(f).not.toHaveBeenCalled()
  vi.stubEnv('AI_RESPONSES_BACKEND_POLICY','openai-only');await expect(callOpenAi({...opts,backend:'gateway'})).rejects.toMatchObject({klass:'forbidden'});expect(f).not.toHaveBeenCalled()
 })
 it('keeps explicit gateway-only backend isolated from direct key',async()=>{
  vi.stubEnv('AI_RESPONSES_BACKEND_POLICY','gateway-only');f.mockResolvedValue(sse([completed()]));expect(await callOpenAi(opts)).toMatchObject({backend:'gateway'});expect(f.mock.calls[0][0]).toBe('https://ai.gateway.lovable.dev/v1/responses')
  expect(new Headers(f.mock.calls[0][1].headers).get('Authorization')).toBeNull()
 })
 it('does not retry a truncated post-acceptance stream even when retries are configured',async()=>{
  f.mockResolvedValue(sse([delta]));await expect(callOpenAi({...opts,maxRetries:2})).rejects.toMatchObject({klass:'upstream'});expect(f).toHaveBeenCalledTimes(1)
 })
 it('cancellation after receiving headers cannot be treated as completion',async()=>{
  const c=new AbortController();f.mockImplementation(async()=>{c.abort();return sse([completed()])});await expect(callOpenAi({...opts,signal:c.signal})).rejects.toMatchObject({klass:'aborted'});expect(f).toHaveBeenCalledTimes(1)
 })
 it('does not resend after a network failure that might have occurred after acceptance',async()=>{
  f.mockRejectedValue(new Error('synthetic transport interruption'))
  await expect(callOpenAi({...opts,maxRetries:2})).rejects.toMatchObject({klass:'network'})
  expect(f).toHaveBeenCalledTimes(1)
 })
 it('does not resend on 5xx or follow cross-host redirects',async()=>{
  f.mockResolvedValue(new Response('synthetic upstream failure',{status:503}))
  await expect(callOpenAi({...opts,maxRetries:2})).rejects.toMatchObject({klass:'upstream'})
  expect(f).toHaveBeenCalledTimes(1)
  expect(f.mock.calls[0][1]).toMatchObject({redirect:'error'})
 })
 it('preserves legacy explicit no-credit fallback only when configured for it',async()=>{
  vi.stubEnv('AI_RESPONSES_BACKEND_POLICY','legacy-failover')
  f.mockResolvedValueOnce(new Response('insufficient_quota',{status:429})).mockResolvedValueOnce(sse([completed()]))
  expect(await callOpenAi(opts)).toMatchObject({backend:'gateway'})
  expect(f).toHaveBeenCalledTimes(2)
 })
 it('rejects invalid retry limits before network dispatch',async()=>{
  await expect(callOpenAi({...opts,maxRetries:10000})).rejects.toMatchObject({klass:'invalid_request'})
  expect(f).not.toHaveBeenCalled()
 })
 it('recognizes split CRLF-delimited UTF-8 frames over a real ReadableStream',async()=>{
  const msg='مرحبا';const parts=new TextEncoder().encode('data: '+JSON.stringify({type:'response.output_text.delta',delta:msg})+'\r\n\r\ndata: '+JSON.stringify(completed())+'\r\n\r\n')
  f.mockResolvedValue(new Response(new ReadableStream({start(c){for(let i=0;i<parts.length;i+=3)c.enqueue(parts.slice(i,i+3));c.close()}}),{headers:{'Content-Type':'text/event-stream'}}))
  expect(await callOpenAi(opts)).toMatchObject({text:msg,usage:{input:4,output:3,total:7}})
 })

})
