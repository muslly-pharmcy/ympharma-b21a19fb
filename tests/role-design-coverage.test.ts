import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { roleDesignCoverage } from '../src/lib/ai/runtime/role-design-coverage'
import { skillAreas } from '../src/lib/ai/runtime/project-skill-creator'
import { specialistContracts } from '../src/lib/ai/runtime/specialist-readiness'
import { agentSkill } from '../src/lib/ai/runtime/agent-skill-catalog'
const expected = ['Master Orchestrator','Strategic Planner','Task Executor','Independent Reviewer','Skill Creator','Recovery Agent','AI Pharmacist','Drug Knowledge','Drug Interaction','Drug Alternatives','Clinical Safety','Prescription OCR','Drug Data Auditor','Women Care','Chronic Care','Pharmacovigilance','Software Architect','Coding Agent','Cybersecurity','Database Agent','Integration Agent','Testing Agent','Performance Agent','DevOps Agent','UX Intelligence','Graphic Design','Motion & 3D','Accessibility','Inventory Agent','Purchasing Agent','Accounting Agent','Financial Auditor','Insurance Agent','Customer Service','Sales Intelligence','Marketing Agent','Demand Forecast','Expiry & FEFO','Document Agent','Privacy & Compliance']

describe('40-role design inventory, never a runtime grant',()=>{
 it('preserves all exact role IDs/names and three historical mappings without inventing registration',()=>{
   const rows=roleDesignCoverage([])
   expect(rows.map(row=>row.id)).toEqual(Array.from({length:40},(_,i)=>i+1))
   expect(rows.map(row=>row.role)).toEqual(expected)
   expect(rows.filter(row=>row.historicalRegistered).map(row=>row.id)).toEqual([7,29,35])
   expect(rows.some(row=>row.registration==='registered_metadata')).toBe(false)
 })
 it('uses every existing Skill Creator area, unique measurable role tests, sources and handoffs',()=>{
   const rows=roleDesignCoverage([])
   expect(new Set(rows.map(row=>row.area))).toEqual(new Set(Object.keys(skillAreas)))
   const cases=rows.flatMap(row=>row.acceptance)
   expect(cases).toHaveLength(80)
   expect(new Set(cases.map(c=>c.id)).size).toBe(80)
   expect(new Set(cases.map(c=>c.scenario)).size).toBe(80)
   for(const row of rows) {
     expect(row.skills.length).toBeGreaterThanOrEqual(2)
     expect(row.sourceRequirements.length).toBeGreaterThanOrEqual(2)
     expect(row.handoff.length).toBeGreaterThan(8)
     expect(row.acceptance.map(c=>c.expected)).toEqual(['ready_to_review','hold_or_deny'])
     expect(row.acceptance.every(c=>c.metric.length>8)).toBe(true)
     if(row.profileReferenceKey)expect(row.profileReferenceId).toBe(agentSkill(row.profileReferenceKey)?.id)
   }
 })
 it('reuses the exact four specialist contracts instead of duplicating their source and skill logic',()=>{
   const rows=roleDesignCoverage([])
   for(const c of specialistContracts) {
     const role=rows.find(row=>row.specialistKey===c.key)!
     expect(role.sourceRequirements).toEqual(c.sourceRequirements)
     expect(role.skills).toEqual(c.skills)
     expect(role.handoff).toBe(c.handoff)
   }
 })
 it('recognizes current exact metadata mappings only; never claims runtime from metadata or profile aliases',()=>{
   const rows=roleDesignCoverage([{key:'pharmacy_assistant',is_active:true,allowed_tools:['search_products']},{key:'marketing',is_active:true,allowed_tools:[]}])
   expect(rows.filter(row=>row.registration==='registered_metadata').map(row=>row.id)).toEqual([7])
   expect(rows.find(row=>row.id===36)?.registration).toBe('not_mapped')
   for(const row of rows)expect(row).toMatchObject({verified:false,sourceTested:false,productionReady:false,canExecute:false,canDeploy:false,addedCapabilities:[]})
   expect(roleDesignCoverage([{key:'pharmacy_assistant',is_active:true,allowed_tools:[]},{key:'pharmacy_assistant',is_active:true,allowed_tools:[]}]).find(row=>row.id===7)?.registration).toBe('registry_unverified')
 })
 it('is displayed in a read-only component without invoking or changing primary readiness activation',()=>{
   const board=readFileSync(new URL('../src/components/admin/RoleDesignCoverageBoard.tsx',import.meta.url),'utf8')
   const route=readFileSync(new URL('../src/routes/_authenticated/ai-runtime.tsx',import.meta.url),'utf8')
   expect(board).toContain('roleDesignCoverage')
   expect(board).toContain('حالة التسجيل الحالية غير متحققة؛ لا يمكن إحصاء المطابقات.')
   expect(roleDesignCoverage(null).filter(row=>row.registration==='registry_unverified').map(row=>row.id)).toEqual([7,29,34,35])
   expect(board).not.toMatch(/invokeAgent|useMutation|onClick=|createProjectSkillDraft/)
   expect(route).toContain('<RoleDesignCoverageBoard registrations={agentsQ.isSuccess ? agentsQ.data : null} />')
   expect(route).toContain('const executionQualified = Boolean(currentRole?.productionReady)')
   expect(route).toContain('if (!executionQualified)')
 })
})
