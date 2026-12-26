import {describe,expect,it} from 'vitest'
import {requiresApproval,requireApprovalReceipt} from '../src/lib/ai/runtime/hitl.server'
import {resolveVolitionRisk} from '../src/lib/ai/runtime/volition.server'
describe('clinical human review threshold',()=>{
 it('never authorizes a high-risk action without pharmacist review',()=>{
  expect(requiresApproval({riskLevel:'high'})).toBe(true)
  expect(requiresApproval({riskLevel:'critical'})).toBe(true)
  expect(requiresApproval({riskLevel:'low',actionKey:'dispense.complete'})).toBe(true)
  expect(requiresApproval({riskLevel:'low'})).toBe(false)
 })
 it('forbids provider downgrading a high or critical verified warning',()=>{
  expect(resolveVolitionRisk('low','high',true)).toBe('high')
  expect(resolveVolitionRisk('moderate','critical',true)).toBe('critical')
  expect(resolveVolitionRisk('high','moderate',true)).toBe('high')
  expect(resolveVolitionRisk('low',null,true)).toBe('moderate')
  expect(resolveVolitionRisk('low',null,false)).toBe('low')
 })
 it('rejects failed, empty and wrong-tenant approval receipts rather than claiming success',()=>{
  expect(requireApprovalReceipt({data:{id:'a',organization_id:'o',status:'pending'},error:null},'o','pending')).toBe('a')
  for(const data of [null,{id:'a',organization_id:'wrong',status:'pending'},{id:'a',organization_id:'o',status:'approved'}])expect(()=>requireApprovalReceipt({data,error:null},'o','pending')).toThrow('Approval operation not confirmed')
  expect(()=>requireApprovalReceipt({data:null,error:{message:'private'}},'o','pending')).toThrow('Approval operation not confirmed')
  expect(()=>requireApprovalReceipt({data:{id:'other',organization_id:'o',status:'approved'},error:null},'o','approved','a')).toThrow('Approval operation not confirmed')
 })

})
