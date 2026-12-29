import { describe, expect, it, vi } from 'vitest'
import { createBudgetReservationClient } from '../src/lib/ai/runtime/budget-reservation.server'
const hold={id:'11111111-1111-4111-8111-111111111111',orgId:'22222222-2222-4222-8222-222222222222',agentKey:'pharmacy_assistant',tokens:100,costCents:5}
const ok=(data:unknown)=>({data,error:null})
const reserve=(override:Record<string,unknown>={})=>({contract_version:3,reserved:true,replay:false,id:hold.id,org:hold.orgId,agent:hold.agentKey,tokens:hold.tokens,cost_cents:hold.costCents,windows:4,...override})
const finish=(tokens:number|null,cost:number|null,state:string,replay=false)=>({contract_version:3,finished:true,replay,id:hold.id,org:hold.orgId,agent:hold.agentKey,reserved_tokens:hold.tokens,reserved_cost_cents:hold.costCents,actual_tokens:tokens,actual_cost_cents:cost,usage_known:tokens!==null,state,same_window_rows:replay?null:tokens===null?0:4})
describe('atomic reservation candidate service client',()=>{
 it('requires exact positive reservation receipt',async()=>{const rpc=vi.fn().mockResolvedValue(ok(reserve()));const client=createBudgetReservationClient(rpc);expect(await client.reserve(hold)).toEqual(hold);expect(rpc).toHaveBeenCalledWith('air_budget_reserve_v3',{p_id:hold.id,p_org:hold.orgId,p_agent:hold.agentKey,p_tokens:100,p_cost:5})})
 it('does not reauthorize a provider call if the prior reserve succeeded but reply was lost',async()=>{const rpc=vi.fn().mockResolvedValue(ok(reserve({reserved:false,replay:true,windows:null})));await expect(createBudgetReservationClient(rpc).reserve(hold)).rejects.toThrow('not confirmed')})
 it('rejects malformed receipts and storage failures',async()=>{for(const result of [ok(reserve({windows:3})),ok(reserve({id:hold.orgId})),{data:null,error:{message:'timeout'}}]){await expect(createBudgetReservationClient(vi.fn().mockResolvedValue(result)).reserve(hold)).rejects.toThrow('not confirmed')}})
 it('does not accept zero, negative or unbounded predicted cost or tokens',async()=>{const rpc=vi.fn(),c=createBudgetReservationClient(rpc);for(const h of [{...hold,tokens:0},{...hold,costCents:-1},{...hold,tokens:10000001}])await expect(c.reserve(h)).rejects.toThrow('not confirmed');expect(rpc).not.toHaveBeenCalled()})
 it('retains the reservation for unknown provider usage, never settles at zero',async()=>{const rpc=vi.fn().mockResolvedValue(ok(finish(null,null,'uncertain')));expect(await createBudgetReservationClient(rpc).finish(hold,{known:false})).toBe('uncertain');expect(rpc).toHaveBeenCalledWith('air_budget_finish_v3',{p_id:hold.id,p_org:hold.orgId,p_agent:hold.agentKey,p_reserved_tokens:hold.tokens,p_reserved_cost:hold.costCents,p_tokens:null,p_cost:null,p_usage_known:false})})
 it('verifies overrun and completed usage results',async()=>{const rpc=vi.fn().mockResolvedValueOnce(ok(finish(101,5,'overrun'))).mockResolvedValueOnce(ok(finish(30,2,'settled',true)));const c=createBudgetReservationClient(rpc);expect(await c.finish(hold,{known:true,tokens:101,costCents:5})).toBe('overrun');expect(await c.finish(hold,{known:true,tokens:30,costCents:2})).toBe('settled')})
 it('rejects a false successful settlement receipt',async()=>{const rpc=vi.fn().mockResolvedValue(ok(finish(101,5,'settled')));await expect(createBudgetReservationClient(rpc).finish(hold,{known:true,tokens:101,costCents:5})).rejects.toThrow('not confirmed')})
})

it('rejects stale or cross-scope receipt values and getter-backed fields',async()=>{
 const responses=[reserve({org:hold.id}),reserve({agent:'other'}),reserve({tokens:99}),reserve({cost_cents:6}),reserve({contract_version:2})]
 for(const data of responses) await expect(createBudgetReservationClient(vi.fn().mockResolvedValue(ok(data))).reserve(hold)).rejects.toThrow('not confirmed')
 let reads=0;const bad={...reserve(),get org(){reads++;return hold.orgId}}
 await expect(createBudgetReservationClient(vi.fn().mockResolvedValue(ok(bad))).reserve(hold)).rejects.toThrow()
 expect(reads).toBe(0)
})
it('rejects wrong scope or actual usage on settlement',async()=>{
 for(const bad of [{...finish(30,2,'settled'),id:hold.orgId},{...finish(30,2,'settled'),org:hold.id},{...finish(30,2,'settled'),agent:'other'},{...finish(30,2,'settled'),actual_tokens:31},{...finish(30,2,'settled'),usage_known:false},{...finish(30,2,'settled'),same_window_rows:7}]){
  await expect(createBudgetReservationClient(vi.fn().mockResolvedValue(ok(bad))).finish(hold,{known:true,tokens:30,costCents:2})).rejects.toThrow()
 }
})

it('rejects getter-backed requests and zero identities before RPC',async()=>{
 let reads=0
 const bad={...hold,get tokens(){reads++;return 100}}
 const rpc=vi.fn()
 const c=createBudgetReservationClient(rpc)
 for(const h of [bad,{...hold,id:'00000000-0000-0000-0000-000000000000'}]) await expect(c.reserve(h)).rejects.toThrow('not confirmed')
 expect(reads).toBe(0);expect(rpc).not.toHaveBeenCalled()
})
it('rejects malformed injected finish usage without accessing getters or mutating DB',async()=>{
 let reads=0
 const rpc=vi.fn(),c=createBudgetReservationClient(rpc)
 const usage={known:true as const,get tokens(){reads++;return 30},costCents:2}
 await expect(c.finish(hold,usage)).rejects.toThrow()
 expect(reads).toBe(0);expect(rpc).not.toHaveBeenCalled()
})
