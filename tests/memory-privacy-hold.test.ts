import { afterAll,afterEach,describe,expect,it,vi } from 'vitest'
const guard=vi.hoisted(()=>{
 const fetch=vi.fn(()=>{throw Error('SYNTHETIC_NETWORK_DENIED')});vi.stubGlobal('fetch',fetch)
 const from=vi.fn(()=>{throw Error('DB must not be accessed')})
 const runClinicalCheck=vi.fn(async()=>({providerId:'synthetic-provider',warnings:[]}))
 return {fetch,from,runClinicalCheck}
})
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{from:guard.from}}))
vi.mock('@/lib/backend/admin.server',()=>({supabaseAdmin:{from:guard.from}}))
vi.mock('@/lib/clinical/engine.server',()=>({runClinicalCheck:guard.runClinicalCheck}))
import {remember,recall,buildContextBlock} from '@/lib/ai/runtime/memory-manager.server'
import {loadClientRecord,renderClientRecordBlock,rememberForClient} from '@/lib/ai/runtime/ego-memory.server'
import {extractDrugMentions,groundClinically} from '@/lib/ai/runtime/clinical-rag.server'
import {EgoMemory} from '@/super-agent/core/ego-memory'
const rec={clientId:'synthetic-patient-ref',displayName:'synthetic-name',allergies:['synthetic-allergy'],chronicConditions:['synthetic-condition'],medicationHistory:['synthetic-drug'],preferences:{secret:'synthetic-pref'},recentInteractions:['synthetic-private-history']}
afterEach(()=>{try{expect(guard.fetch).not.toHaveBeenCalled();expect(guard.from).not.toHaveBeenCalled();expect(guard.runClinicalCheck).not.toHaveBeenCalled()}finally{guard.fetch.mockClear();guard.from.mockClear();guard.runClinicalCheck.mockClear()}})
afterAll(()=>vi.unstubAllGlobals())
describe('legacy private memory is not reusable',()=>{
 it('blocks org+agent-only recall before datastore access',async()=>{await expect(recall('synthetic-org','agent','working')).rejects.toThrow('MEMORY_SCOPE_REVIEW_REQUIRED')})
 it('blocks raw learning before datastore access',async()=>{await expect(remember({organizationId:'synthetic-org',agentKey:'agent',layer:'short',content:'private Q/A'})).rejects.toThrow('MEMORY_SCOPE_REVIEW_REQUIRED')})
 it('blocks prompt building from legacy unscoped memory',async()=>{await expect(buildContextBlock('synthetic-org','agent')).rejects.toThrow('MEMORY_SCOPE_REVIEW_REQUIRED')})
 it('blocks unverified patient record read',async()=>{await expect(loadClientRecord('synthetic-org',rec.clientId)).rejects.toThrow('استشر الصيدلي')})
 it('cannot render a supplied private patient record into provider context',()=>{expect(()=>renderClientRecordBlock(rec)).toThrow('استشر الصيدلي')})
 it('cannot persist unreviewed patient feedback or preferences',async()=>{await expect(rememberForClient({organizationId:'synthetic-org',agentKey:'agent',clientId:rec.clientId,content:'synthetic private'})).rejects.toThrow('استشر الصيدلي')})
 it('direct clinical grounding cannot forward a constructed record',async()=>{
   expect(extractDrugMentions('synthetic-drug',rec)).toEqual([])
   expect(await groundClinically({record:rec,drugNames:['synthetic-drug']})).toMatchObject({ran:false,providerId:null,confidence:'unverified',block:''})
 })
 it('Sun Guardian singleton stores and recalls no cross-actor experience',async()=>{
   const memory=new EgoMemory({from:guard.from} as never)
   await expect(memory.reflectOnExperience({intent:'synthetic request',response:'private response',userFeedback:'positive'})).resolves.toEqual({stored:false,reason:'reviewed_scope_required'})
   expect(memory.getRelevantExperiences('synthetic request')).toEqual([])
   expect(memory.getPersonalityModifier()).not.toContain('private')
 })
 it('synthetic fetch guard refuses outbound before transport',()=>{
   try{expect(()=>fetch('https://example.invalid/blocked')).toThrow('SYNTHETIC_NETWORK_DENIED');expect(guard.fetch).toHaveBeenCalledTimes(1)}finally{guard.fetch.mockClear()}
 })
})
