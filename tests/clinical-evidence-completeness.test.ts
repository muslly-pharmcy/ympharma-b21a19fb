import {describe,expect,it} from 'vitest'
import { runClinicalCheck } from '@/lib/clinical/engine.server'
import { resolveExactDrugEntities } from '@/lib/clinical/local-db-provider.server'
describe('clinical evidence completeness and exact identity',()=>{
 it('never treats a null or partially implemented local provider as complete',async()=>{
  const input={patient:{patientId:'synthetic',knownAllergies:[],activeConditions:[]},drugs:[]}
  expect((await runClinicalCheck(input,'null')).status).toBe('incomplete')
  const local=await runClinicalCheck(input,'local-db')
  expect(local.status).toBe('incomplete')
  expect(local.warnings.some(w=>w.code==='clinical-check-incomplete')).toBe(true)
 })
 it('never resolves prefix-only or ambiguous generic entity names',()=>{
  const rows=[{id:'1',name_ar:null,name_en:'QA alpha'},{id:'2',name_ar:null,name_en:'QA Alpha'},{id:'3',name_ar:null,name_en:'synthetic beta'}]
  const got=resolveExactDrugEntities(rows,['QA alpha','synthetic beta extra','synthetic beta'])
  expect(got.has('QA alpha')).toBe(false);expect(got.has('synthetic beta extra')).toBe(false);expect(got.get('synthetic beta')?.entityId).toBe('3')
 })
})
