import { describe, it, expect, vi } from 'vitest'
import type { ClinicalCheckResult } from '@/lib/clinical/engine.server'
import type { ClientRecord } from '@/lib/ai/runtime/ego-memory.server'
import { groundClinically } from '@/lib/ai/runtime/clinical-rag.server'
const mock=vi.hoisted(()=>({run: vi.fn()}))
vi.mock('@/lib/clinical/engine.server',()=>({runClinicalCheck:mock.run}))
const record: ClientRecord={clientId:'synthetic',displayName:null,allergies:[],chronicConditions:[],medicationHistory:[],preferences:{},recentInteractions:[]}
const result: ClinicalCheckResult={providerId:'local-db',providerName:'fixture',ranAt:'2027-01-02T00:00:00Z',status:'incomplete',notEvaluated:['dose','renal'],warnings:[{category:'interaction',severity:'high',code:'clinical-check-incomplete',message:'synthetic incomplete notice',source:'local-db'}]}
describe('Clinical RAG availability',()=>{
  it('does not label an incomplete local provider as verified',async()=>{
    mock.run.mockResolvedValueOnce(result)
    const r=await groundClinically({record,drugNames:['synthetic ingredient']})
    expect(r.ran).toBe(true)
    expect(r.confidence).toBe('partial')
    expect(r.block).toContain('dose, renal')
    expect(r.block).toContain('not evaluated')
  })
  it('preserves actual warnings from a partial provider without certifying the check',async()=>{
    const warning={category:'allergy' as const,severity:'critical' as const,code:'fixture',message:'synthetic advisory warning',source:'test'}
    mock.run.mockResolvedValueOnce({...result,warnings:[warning,...result.warnings]})
    const r=await groundClinically({record,drugNames:['synthetic ingredient']})
    expect(r.confidence).toBe('partial')
    expect(r.highestSeverity).toBe('critical')
    expect(r.warnings).toContainEqual(warning)
  })
  it('keeps a complete configured result distinguishable from partial output',async()=>{
    mock.run.mockResolvedValueOnce({...result,status:'complete',notEvaluated:[],warnings:[]})
    const r=await groundClinically({record,drugNames:['synthetic ingredient']})
    expect(r.confidence).toBe('verified')
    expect(r.block).toContain('do NOT state that the combination is safe')
  })
})
