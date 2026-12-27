import { describe, expect, it, vi } from 'vitest'
import * as mod from '../src/lib/ai/runtime/budget-reservation.server'
const request={id:'11111111-1111-4111-8111-111111111111',orgId:'22222222-2222-4222-8222-222222222222',agentKey:'pharmacy_assistant',tokens:100,costCents:5}
const ok=(data:unknown)=>({data,error:null})
const bound={contract_version:3,id:request.id,org:request.orgId,agent:request.agentKey}
const reserve=ok({...bound,reserved:true,replay:false,windows:4,tokens:100,cost_cents:5})
const finish=(tokens:number|null,cost:number|null,state:string)=>ok({...bound,finished:true,replay:false,reserved_tokens:100,reserved_cost_cents:5,actual_tokens:tokens,actual_cost_cents:cost,usage_known:tokens!==null,state,same_window_rows:tokens===null?0:4})
const settled=finish(75,3,'settled')
const uncertain=finish(null,null,'uncertain')
const overrun=finish(101,3,'overrun')
type RPC = Parameters<typeof mod.createBudgetReservationClient>[0]
type Provider = () => Promise<{output:string;usage:unknown}>
const run=(rpc:RPC,provider:Provider)=>mod.runReservedProviderCall(mod.createBudgetReservationClient(rpc),request,provider)
describe('provider admission must have reservation and settlement',()=>{
 it('reserves before provider and returns only confirmed known settlement',async()=>{
  const rpc=vi.fn().mockResolvedValueOnce(reserve).mockResolvedValueOnce(settled)
  const provider=vi.fn().mockResolvedValue({output:'synthetic response',usage:{known:true,tokens:75,costCents:3}})
  const result=await run(rpc,provider)
  expect(provider).toHaveBeenCalledTimes(1);expect(rpc.mock.invocationCallOrder[0]).toBeLessThan(provider.mock.invocationCallOrder[0])
  expect(result).toEqual({output:'synthetic response',state:'settled'})
 })
 it('never calls provider with missing reservation or replay',async()=>{
  for(const denial of [ok({id:request.id,reserved:false,replay:true,windows:4}),{data:null,error:{message:'rejected'}}]){
   const provider=vi.fn();await expect(run(vi.fn().mockResolvedValue(denial),provider)).rejects.toThrow();expect(provider).not.toHaveBeenCalled()
  }
 })
 it('holds unknown usage when provider throws and never retries',async()=>{
  const rpc=vi.fn().mockResolvedValueOnce(reserve).mockResolvedValueOnce(uncertain)
  const provider=vi.fn().mockRejectedValue(new Error('provider timeout'))
  await expect(run(rpc,provider)).rejects.toThrow()
  expect(provider).toHaveBeenCalledTimes(1);expect(rpc).toHaveBeenNthCalledWith(2,'air_budget_finish_v3',{p_id:request.id,p_org:request.orgId,p_agent:request.agentKey,p_reserved_tokens:request.tokens,p_reserved_cost:request.costCents,p_tokens:null,p_cost:null,p_usage_known:false})
 })
 it('does not return response on missing usage or overrun',async()=>{
  for(const [usage,receipt] of [[undefined,uncertain],[{known:true,tokens:101,costCents:3},overrun]]){
   const rpc=vi.fn().mockResolvedValueOnce(reserve).mockResolvedValueOnce(receipt)
   const provider=vi.fn().mockResolvedValue({output:'never return',usage})
   await expect(run(rpc,provider)).rejects.toThrow();expect(provider).toHaveBeenCalledTimes(1);expect(rpc).toHaveBeenCalledTimes(2)
  }
 })
 it('does not return response or retry after settlement error',async()=>{
  const rpc=vi.fn().mockResolvedValueOnce(reserve).mockResolvedValueOnce({data:null,error:{message:'failed'}})
  const provider=vi.fn().mockResolvedValue({output:'never return',usage:{known:true,tokens:55,costCents:2}})
  await expect(run(rpc,provider)).rejects.toThrow();expect(provider).toHaveBeenCalledTimes(1);expect(rpc).toHaveBeenCalledTimes(2)
 })
})

it('retains unknown usage without invoking malicious accessors on malformed receipt',async()=>{
 let reads=0
 const receipt={output:'must not return',get usage(){reads++;throw Error('invalid')}}
 const rpc=vi.fn().mockResolvedValueOnce(reserve).mockResolvedValueOnce(uncertain)
 await expect(run(rpc,vi.fn().mockResolvedValue(receipt))).rejects.toThrow()
 expect(reads).toBe(0);expect(rpc).toHaveBeenCalledTimes(2)
})

it('provider reserve failures and uncertain post-provider outcomes are terminal, never retry/failover',async()=>{
 const {classifyThrownAi,isRetryableAiError,shouldFailoverAiError,aiUserMessage}=await import('../src/lib/ai/error-classify')
 const provider=vi.fn().mockRejectedValue(new Error('network timeout'))
 for(const [rpc,expected] of [[vi.fn().mockResolvedValue({data:null,error:{message:'timeout'}}),'budget_reservation_unconfirmed'],[vi.fn().mockResolvedValueOnce(reserve).mockResolvedValueOnce(uncertain),'provider_settlement_review_required']] as const){
  const caught=await run(rpc,provider).catch(e=>e)
  const klass=classifyThrownAi(caught)
  expect(klass).toBe(expected);expect(isRetryableAiError(klass)).toBe(false);expect(shouldFailoverAiError(klass)).toBe(false)
  if(expected==='provider_settlement_review_required')expect(aiUserMessage(klass)).not.toContain('لم يُنفّذ')
 }
 expect(provider).toHaveBeenCalledTimes(1)
})

it('provider response with inherited usage is held and output is never returned',async()=>{
 const malformed={output:'do not return',usage:Object.assign(Object.create({inherited:true}),{known:true,tokens:75,costCents:3})}
 const rpc=vi.fn().mockResolvedValueOnce(reserve).mockResolvedValueOnce(uncertain)
 await expect(run(rpc,vi.fn().mockResolvedValue(malformed))).rejects.toThrow()
 expect(rpc).toHaveBeenNthCalledWith(2,'air_budget_finish_v3',{p_id:request.id,p_org:request.orgId,p_agent:request.agentKey,p_reserved_tokens:100,p_reserved_cost:5,p_tokens:null,p_cost:null,p_usage_known:false})
})
