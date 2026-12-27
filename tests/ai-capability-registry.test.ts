import { describe, expect, it } from 'vitest'
import { CapabilityLookupError,resolveCapabilityLookup } from '../src/lib/ai/runtime/capability-registry.server'
const org='11111111-1111-4111-8111-111111111111', agent='pharmacy_assistant'
const row={organization_id:org,agent_key:agent,can_read:true,can_write:false,can_execute:true,can_call_tools:true,can_approve:false,can_learn:false,allowed_domains:[]}
const resolve=(result:unknown,who=org,key=agent)=>resolveCapabilityLookup(who,key,result as Parameters<typeof resolveCapabilityLookup>[2])
describe('strict staged scoped capability lookup',()=>{
 it('rejects implicit authority and returns only denied flags on explicit absent row',()=>{
  expect(resolve({data:null,error:null})).toEqual({agent_key:agent,can_read:false,can_write:false,can_execute:false,can_call_tools:false,can_approve:false,can_learn:false,allowed_domains:[]})
 })
 it('accepts exact same-org capability row without granting extra fields',()=>{
  const {organization_id:_scope,...cap}=row;expect(resolve({data:row,error:null})).toEqual(cap)
 })
 it.each([{data:null,error:undefined},{data:null,error:{message:'timeout'}},{data:undefined,error:null}, {data:{...row,organization_id:'22222222-2222-4222-8222-222222222222'},error:null},{data:{...row,agent_key:'other'},error:null},{data:{...row,can_learn:'true'},error:null},{data:{...row,raw:'x'},error:null},{data:{...row,allowed_domains:['x','x']},error:null}])('denies malformed or cross-scope receipt',bad=>expect(()=>resolve(bad)).toThrow(CapabilityLookupError))
 it('denies invalid org or agent key even with null row',()=>{
  expect(()=>resolve({data:null,error:null},'not-uuid')).toThrow(CapabilityLookupError)
  expect(()=>resolve({data:null,error:null},org,' bad key')).toThrow(CapabilityLookupError)
 })
})

it('denies accessor-backed or inherited capability row without reading getter',()=>{
 let reads=0
 const evil={...row,get can_read(){reads++;return true}}
 expect(()=>resolve({data:evil,error:null})).toThrow(CapabilityLookupError)
 expect(reads).toBe(0)
 expect(()=>resolve({data:Object.assign(Object.create({inherited:true}),row),error:null})).toThrow(CapabilityLookupError)
})
