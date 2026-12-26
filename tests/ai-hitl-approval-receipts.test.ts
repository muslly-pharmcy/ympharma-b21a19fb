import { beforeEach, describe, expect, it, vi } from 'vitest'
const { db, response, calls } = vi.hoisted(() => {
 const response={result:{data:null,error:null} as {data:unknown,error:unknown}}
 const calls:{insert:unknown;update:unknown;select:unknown;eq:unknown[]}={insert:null,update:null,select:null,eq:[]}
 const db={from:vi.fn((_table:string)=>db),insert:vi.fn((value:unknown)=>{calls.insert=value;return db}),update:vi.fn((value:unknown)=>{calls.update=value;return db}),select:vi.fn((value:unknown)=>{calls.select=value;return db}),eq:vi.fn((...pair:unknown[])=>{calls.eq.push(pair);return db}),maybeSingle:vi.fn(async()=>response.result)}
 return {db,response,calls}
})
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:db}))
import { requestApproval, decideApproval } from '../src/lib/ai/runtime/hitl.server'
const req={organizationId:'org',runId:'run',agentKey:'pharmacy',actionKey:'clinical.override',riskLevel:'high' as const,reason:'review',requestedBy:'staff',correlationId:'request'}
const matching={id:'approval',organization_id:'org',status:'pending',run_id:'run',agent_key:'pharmacy',action_key:'clinical.override',risk_level:'high',requested_by:'staff',correlation_id:'request'}
describe('HITL persistence receipt binding',()=>{
 beforeEach(()=>{calls.insert=null;calls.update=null;calls.select=null;calls.eq=[];response.result={data:matching,error:null}})
 it('binds pending creation to exact operation and requester',async()=>{
  expect(await requestApproval(req)).toBe('approval')
  expect(calls.insert).toMatchObject({status:'pending',run_id:'run',requested_by:'staff'})
  for(const f of ['run_id','agent_key','action_key','risk_level','requested_by','correlation_id']){
   response.result={data:{...matching,[f]:'different'},error:null}
   await expect(requestApproval(req)).rejects.toThrow('Approval operation not confirmed')
  }
 })
 it('rejects missing or erroneous approval receipts',async()=>{
  for(const r of [{data:null,error:null},{data:matching,error:{message:'failed'}}]){response.result=r;await expect(requestApproval(req)).rejects.toThrow('Approval operation not confirmed')}
 })
 it('binds decision to exact reviewer and pending compare-and-set',async()=>{
  response.result={data:{...matching,status:'approved',decided_by:'reviewer'},error:null}
  await decideApproval({organizationId:'org',approvalId:'approval',decidedBy:'reviewer',approve:true})
  expect(calls.eq).toEqual([['id','approval'],['organization_id','org'],['status','pending']])
  expect(calls.update).toMatchObject({status:'approved',decided_by:'reviewer'})
  response.result={data:{...matching,status:'approved',decided_by:'other'},error:null}
  await expect(decideApproval({organizationId:'org',approvalId:'approval',decidedBy:'reviewer',approve:true})).rejects.toThrow('Approval operation not confirmed')
 })
})
