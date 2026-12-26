import { beforeEach, describe, expect, it, vi } from 'vitest'
import { decodePolicyRows, evaluatePolicyWithRegistry } from '../src/lib/ai/runtime/policy-engine.server'
import type { Actor } from '../src/lib/session.server'
const actor={organizationId:'org-a',roles:[],orgRole:'pharmacist'} as unknown as Actor
const call={fromAgent:null,toAgent:'pharmacy_assistant',purpose:'invoke',context:{tier:'balanced'}}
const row=(rule:unknown)=>({key:'policy',subject:'agent.invoke',rule,priority:1,is_active:true})
const order=vi.fn()
const evaluatePolicy=(a:Actor,c:typeof call,subject:string)=>evaluatePolicyWithRegistry(a,c,subject,async (org,scope)=>{
 expect(org).toBe(a.organizationId);expect(scope).toBe(subject)
 return decodePolicyRows(await order(),scope)
})
beforeEach(()=>order.mockReset())
describe('policy registry fail-closed',()=>{
 it('denies a database error rather than treating it as an empty policy list',async()=>{
  order.mockResolvedValue({data:null,error:{message:'database unavailable'}})
  expect(await evaluatePolicy(actor,call,'agent.invoke')).toMatchObject({allowed:false,policyKey:'policy_registry_unavailable'})
 })
 it('denies a rejected transport call',async()=>{
  expect(await evaluatePolicyWithRegistry(actor,call,'agent.invoke',async()=>{throw new Error('fetch failed')})).toMatchObject({allowed:false,policyKey:'policy_registry_unavailable'})
 })
 it('requires human approval and does not silently ignore malformed requirements',async()=>{
  order.mockResolvedValueOnce({data:[row({require:['human_approval']})],error:null}).mockResolvedValueOnce({data:[row({require:['unsafe_rule']})],error:null})
  expect(await evaluatePolicy(actor,call,'agent.invoke')).toMatchObject({allowed:false,requiresApproval:true})
  expect(await evaluatePolicy(actor,call,'agent.invoke')).toMatchObject({allowed:false,policyKey:'policy_registry_unavailable'})
 })
 it('never reuses a cached allow after registry failure or changed denial',async()=>{
  order.mockResolvedValueOnce({data:[],error:null}).mockResolvedValueOnce({data:null,error:{message:'denied'}}).mockResolvedValueOnce({data:[row({deny:true,reason:'blocked'})],error:null})
  expect(await evaluatePolicy(actor,call,'agent.invoke')).toEqual({allowed:true})
  expect(await evaluatePolicy(actor,call,'agent.invoke')).toMatchObject({allowed:false})
  expect(await evaluatePolicy(actor,call,'agent.invoke')).toMatchObject({allowed:false,deniedReason:'blocked'})
  expect(order).toHaveBeenCalledTimes(3)
 })
 it('rejects malformed rules and subject mismatch',async()=>{
  order.mockResolvedValueOnce({data:[row({deny:'false'})],error:null}).mockResolvedValueOnce({data:[{...row({}),subject:'agent.other'}],error:null})
  expect(await evaluatePolicy(actor,call,'agent.invoke')).toMatchObject({allowed:false})
  expect(await evaluatePolicy(actor,call,'agent.invoke')).toMatchObject({allowed:false})
 })
 it('rejects unsupported predicate objects, arrays, unknown fields, and missing context',async()=>{
  const invalid=[{when:{tier:{equals:'balanced'}},deny:true},{when:{tier:['balanced']},deny:true},{denny:true}]
  for(const rule of invalid){order.mockResolvedValueOnce({data:[row(rule)],error:null});expect(await evaluatePolicy(actor,call,'agent.invoke')).toMatchObject({allowed:false,policyKey:'policy_registry_unavailable'})}
  order.mockResolvedValueOnce({data:[row({when:{unknown_context:'x'},deny:true})],error:null})
  expect(await evaluatePolicy(actor,call,'agent.invoke')).toMatchObject({allowed:false,deniedReason:'Policy context unavailable'})
 })
 it('keeps valid role rules and explicit no-match behavior',async()=>{
  order.mockResolvedValueOnce({data:[row({require:['role:doctor']})],error:null}).mockResolvedValueOnce({data:[row({when:{tier:'deep'},deny:true})],error:null})
  expect(await evaluatePolicy(actor,call,'agent.invoke')).toMatchObject({allowed:false,deniedReason:'requires role doctor'})
  expect(await evaluatePolicy(actor,call,'agent.invoke')).toEqual({allowed:true})
 })
})
