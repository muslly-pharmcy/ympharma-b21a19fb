import React from 'react'
import { describe, it, expect, vi, afterEach, afterAll } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { runClinicalCheck, type ClinicalCheckResult } from '@/lib/clinical/engine.server'
import { registerProvider } from '@/lib/clinical/registry.server'
import { nullProvider } from '@/lib/clinical/null-provider'
import { ClinicalWarningsPanel } from '@/components/clinical/ClinicalWarningsPanel'
import type { ClinicalCheckInput } from '@/domain/clinical/types'

const state = vi.hoisted(() => ({ data: undefined as ClinicalCheckResult | undefined, isError: false, isPending: false }))
vi.mock('@tanstack/react-query', () => ({ useMutation: () => ({ ...state, mutate() {} }) }))
vi.mock('@/lib/clinical.functions', () => ({ runClinicalCheckForPrescription: vi.fn() }))
vi.mock('@/integrations/supabase/client.server', () => { throw new Error('SYNTHETIC_TEST_DB_DENIED') })
const input: ClinicalCheckInput = { patient: { patientId:'synthetic', knownAllergies:[],activeConditions:[] },drugs:[] }
const all = ['allergy','interaction','dose','contraindication','pregnancy','renal','hepatic']
const outbound = vi.fn(() => { throw new Error('SYNTHETIC_TEST_NETWORK_DENIED') })
vi.stubGlobal('fetch', outbound)
afterEach(() => {
  cleanup()
  try { expect(outbound).not.toHaveBeenCalled() }
  finally { outbound.mockClear() }
})
afterAll(() => vi.unstubAllGlobals())
describe('Explicit availability of clinical adapters',()=>{
  it('null and unknown providers never imply complete checks',async()=>{
    for(const provider of ['null','UNKNOWN']) {
      const result=await runClinicalCheck(input,provider)
      expect(result.status).toBe('incomplete')
      expect(result.notEvaluated).toEqual(all)
      expect(result.warnings.map(w=>w.code)).toEqual(['clinical-check-incomplete'])
    }
  })
  it('local provider reports all five unsupported checks',async()=>{
    const result=await runClinicalCheck(input,'local-db')
    expect(result.status).toBe('incomplete')
    expect(result.notEvaluated).toEqual(['dose','contraindication','pregnancy','renal','hepatic'])
  })
  it('one synchronous adapter failure does not suppress real warnings',async()=>{
    registerProvider({...nullProvider,id:'sync-failure-test',
      allergy:{async check(){return [{category:'allergy',severity:'critical',code:'fixture',message:'synthetic warning',source:'test'}]}},
      interaction:{check(){throw new Error('synthetic failure')}}})
    const result=await runClinicalCheck(input,'sync-failure-test')
    expect(result.status).toBe('incomplete')
    expect(result.notEvaluated).toContain('interaction')
    expect(result.warnings[0]?.code).toBe('fixture')
  })
  it('panel clearly shows missing checks without reassuring green result',()=>{
    state.data={providerId:'fixture',providerName:'fixture',ranAt:'2027-01-02T00:00:00Z',warnings:[],status:'incomplete',notEvaluated:['dose','renal']}
    render(<ClinicalWarningsPanel prescriptionId="synthetic"/>)
    expect(screen.getByText(/لم تُستكمل/)).toBeTruthy()
    expect(screen.getByText(/الجرعة.*وظائف الكلى/)).toBeTruthy()
    expect(screen.queryByText('لا توجد تنبيهات من المزوّد الحالي.')).toBeNull()
  })
  it('completed empty output is not a certification of clinical safety',()=>{
    state.data={providerId:'fixture',providerName:'fixture',ranAt:'2027-01-02T00:00:00Z',warnings:[],status:'complete',notEvaluated:[]}
    render(<ClinicalWarningsPanel prescriptionId="synthetic"/>)
    expect(screen.getByText(/ليس تأكيدًا للأمان/)).toBeTruthy()
  })
})
