import { describe, expect, it } from 'vitest'
import { agentSkill } from '../src/lib/ai/runtime/agent-skill-catalog'
import { specialistReadiness } from '../src/lib/ai/runtime/specialist-readiness'
const pharmacy = { key:'pharmacy_assistant', is_active:true, allowed_tools:['search_products'] }
const tools = [{key:'search_products'}, {key:'list_low_stock'}, {key:'list_expiring_soon'}, {key:'ops_snapshot'}]
const row=(r:unknown,t:unknown=tools)=>specialistReadiness(r as never,t as never).find(x=>x.key==='pharmacy_assistant')!
describe('specialist source readiness, never authorization',()=>{
  it('distinguishes missing contract registration from valid active registration',()=>{
    expect(row([])).toMatchObject({registered:false,status:'design_only',productionReady:false})
    expect(row([pharmacy])).toMatchObject({registered:true,status:'registered_not_verified',toolGate:'pass',runtimeVerified:false,sourceTested:false,productionReady:false})
  })
  it('rejects duplicate or malformed registration, including unrelated invalid entries',()=>{
    for(const input of [[pharmacy,pharmacy],[{...pharmacy,allowed_tools:null}],[{...pharmacy,allowed_tools:['search_products','search_products']}],[{...pharmacy,is_active:false}],[pharmacy,{key:'bad',allowed_tools:[]}],null]) {
      expect(row(input)).toMatchObject({registered:false,status:'registry_invalid',productionReady:false})
    }
  })
  it('rejects sparse arrays and inherited row metadata instead of treating them as registrations',()=>{
    const inherited=Object.create(pharmacy)
    expect(row([inherited])).toMatchObject({registered:false,status:'registry_invalid'})
    expect(row([{...pharmacy,allowed_tools:new Array(1)}])).toMatchObject({registered:false,status:'registry_invalid'})
  })
  it('never substitutes missing or unknown tool registry with positive evidence',()=>{
    expect(row([pharmacy],null)).toMatchObject({toolGate:'unknown',productionReady:false})
    expect(row([pharmacy],[])).toMatchObject({toolGate:'blocked',unknownTools:['search_products'],productionReady:false})
    expect(row([pharmacy],[{key:'search_products'},{key:'search_products'}])).toMatchObject({toolGate:'unknown',productionReady:false})
  })
  it('requires exact contract tool set and flags extra declared tools',()=>{
    expect(row([{...pharmacy,allowed_tools:[]}])).toMatchObject({missingTools:['search_products'],toolGate:'blocked'})
    expect(row([{...pharmacy,allowed_tools:['search_products','ops_snapshot']}])).toMatchObject({unexpectedTools:['ops_snapshot'],toolGate:'blocked'})
  })
  it('requires explicit scope, capability, approval, source and independent proof without trusting claimed fields',()=>{
    const role=row([{...pharmacy,scope:'all',approved:true,verified:true,sourceTested:true}])
    expect(role.productionReady).toBe(false)
    for(const gate of ['scope','capability','approval','source','independent_review','live_runtime']) {
      expect(role.gates.find((g:{id:string})=>g.id===gate)).toMatchObject({status:'unverified'})
    }
  })
  it('defines four distinct role handoffs, evidence, skills and acceptance checks',()=>{
    const roles=specialistReadiness([] as never,tools as never)
    expect(roles).toHaveLength(4)
    for(const r of roles) {
      expect(agentSkill(r.key)?.id).toBe(r.skillProfileId)
      expect(r.handoff.length).toBeGreaterThan(8)
      expect(r.sourceRequirements.length).toBeGreaterThanOrEqual(3)
      expect(r.acceptance.length).toBeGreaterThanOrEqual(3)
      expect(r.forbidden.length).toBeGreaterThan(8)
    }
  })
})

describe('existing specialist readiness regression, updated to exact active/tool contract', () => {
  it('separates designed customer from configured roles without claiming live readiness', () => {
    const roles = specialistReadiness([
      { key: 'pharmacy_assistant', is_active: true, allowed_tools: ['search_products'] },
      { key: 'inventory_analyst', is_active: true, allowed_tools: ['list_low_stock'] },
      { key: 'executive_assistant', is_active: true, allowed_tools: ['ops_snapshot'] },
    ], tools)
    expect(roles).toHaveLength(4)
    expect(roles.find(({ key }) => key === 'customer_agent')?.status).toBe('design_only')
    expect(roles.find(({ key }) => key === 'inventory_analyst')?.missingTools).toEqual(['list_expiring_soon'])
    expect(roles.every(({ runtimeVerified, productionReady }) => !runtimeVerified && !productionReady)).toBe(true)
  })
})
