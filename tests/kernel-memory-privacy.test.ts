import {afterAll,afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
const fx=vi.hoisted(()=>{
 const fetch=vi.fn(()=>{throw Error('SYNTHETIC_NETWORK_DENIED')});vi.stubGlobal('fetch',fetch)
 return {
  fetch,from:vi.fn(),audit:vi.fn(),runs:vi.fn(),generateText:vi.fn(),ground:vi.fn(),
  loadRecord:vi.fn(),renderRecord:vi.fn(),rememberClient:vi.fn(),memoryBlock:vi.fn(),remember:vi.fn(),
  volition:vi.fn(),tool:vi.fn(),
 }
})
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{from:fx.from}}))
vi.mock('@/lib/backend/admin.server',()=>({supabaseAdmin:{from:fx.from}}))
vi.mock('ai',()=>({generateText:fx.generateText}))
vi.mock('@/lib/ai/runtime/kernel-write-receipt',()=>({requireKernelWriteReceipt:(receipt:{data:{id:string};error:unknown})=>{if(receipt.error||!receipt.data?.id)throw Error('missing receipt');return receipt.data.id}}))
vi.mock('@/lib/ai/gateway.server',()=>({createLovableAiGatewayProvider:()=>()=>({synthetic:true})}))
vi.mock('@/lib/ai/tools.server',()=>({getTool:()=>{throw Error('tool access denied')},listTools:()=>[]}))
vi.mock('@/lib/ai/runtime/prompt-registry.server',()=>({loadApprovedPrompt:async()=>({system_prompt:'synthetic approved prompt'})}))
vi.mock('@/lib/ai/runtime/model-router',()=>({routeModel:()=>({model:'synthetic',estimatedCostPerMTokenCents:0})}))
vi.mock('@/lib/ai/runtime/tool-registry.server',()=>({runToolWithPolicy:fx.tool,getToolMeta:()=>null,validateToolInput:()=>{}}))
vi.mock('@/lib/ai/runtime/capability-registry.server',()=>({CapabilityLookupError:class extends Error{},loadCapabilities:async()=>({can_execute:true,can_call_tools:false,can_learn:true}),requireCapability:()=>{}}))
vi.mock('@/lib/ai/runtime/safety-layer.server',()=>({preflight:async(_a:unknown,_c:unknown,input:string)=>({ok:true,redactedInput:input,decision:{allowed:true}})}))
vi.mock('@/lib/ai/runtime/budget-engine.server',()=>({checkBudgets:async()=>({allowed:true}),settleBudgets:async()=>{}}))
vi.mock('@/lib/ai/runtime/evaluation-engine.server',()=>({recordEvaluation:async()=>{}}))
vi.mock('@/lib/ai/runtime/memory-manager.server',()=>({buildContextBlock:fx.memoryBlock,remember:fx.remember}))
vi.mock('@/lib/ai/runtime/ego-memory.server',()=>({loadClientRecord:fx.loadRecord,renderClientRecordBlock:fx.renderRecord,rememberForClient:fx.rememberClient}))
vi.mock('@/lib/ai/runtime/clinical-rag.server',()=>({groundClinically:fx.ground,extractDrugMentions:()=>['synthetic-drug']}))
vi.mock('@/lib/ai/runtime/volition.server',()=>({runVolition:fx.volition,minimumClinicalRisk:()=> 'low',renderVolitionDirective:()=> 'synthetic planner'}))
vi.mock('@/lib/ai/runtime/hitl.server',()=>({requestApproval:async()=>null,requiresApproval:()=>false}))
import {dispatch} from '@/lib/ai/runtime/kernel.server'
const actor={organizationId:'synthetic-org',userId:'synthetic-actor',branchId:null,roles:[],orgRole:'pharmacist',correlationId:'synthetic-qa',ip:null,userAgent:null}
const receipt=(id:string)=>({select:()=>({single:async()=>({data:{id},error:null})})})
const output='synthetic unreviewed output'
beforeEach(()=>{
 vi.stubEnv('LOVABLE_API_KEY','synthetic-only')
 fx.from.mockImplementation((table:string)=>{
  if(table==='air_kernel_calls')return {insert:fx.audit}
  if(table==='air_agents')return {select:()=>({eq:(_column:string,key:string)=>({maybeSingle:async()=>({data:{key,prompt_key:'prompt',model:null,is_active:true,allowed_tools:[],temperature:0,max_tokens:50},error:null})})})}
  if(table==='air_runs')return {insert:fx.runs,update:()=>({eq:()=>({eq:()=>({eq:()=>receipt('run')})})})}
  throw Error('unexpected table')
 })
 fx.audit.mockImplementation(()=>receipt('audit'));fx.runs.mockImplementation(()=>receipt('run'))
 fx.memoryBlock.mockResolvedValue('legacy-other-actor-private-context');fx.remember.mockResolvedValue(undefined)
 fx.loadRecord.mockResolvedValue({clientId:'private-client',medicationHistory:['private drug']})
 fx.renderRecord.mockReturnValue('private-record-context');fx.rememberClient.mockResolvedValue(undefined)
 fx.ground.mockResolvedValue({ran:true,providerId:'mock',confidence:'verified',warnings:[{source:'fixture'}],highestSeverity:null,block:'private-clinical-context'})
 fx.volition.mockResolvedValue({riskLevel:'low',thought:'stable',plan:[],critique:'safe',requiresHumanVerification:false})
 fx.generateText.mockResolvedValue({text:output,usage:{totalTokens:1}})
})
afterEach(()=>{try{expect(fx.fetch).not.toHaveBeenCalled()}finally{vi.unstubAllEnvs();vi.clearAllMocks()}})
afterAll(()=>vi.unstubAllGlobals())
describe('kernel external patient and legacy-memory boundary',()=>{
 it.each(['synthetic operational question','جرعة دواء',''])('holds supplied client ID before any provider/record/agent access (%s)',async input=>{
  vi.stubEnv('LOVABLE_API_KEY','')
  await expect(dispatch(actor as never,{agentKey:'agent',input,clientId:'synthetic-secret-client'})).rejects.toThrow('استشر الصيدلي')
  expect(fx.from.mock.calls).toEqual([['air_kernel_calls']])
  expect(fx.audit).toHaveBeenCalledWith(expect.objectContaining({allowed:false,policy_key:'patient_external_generation_blocked'}))
  expect(JSON.stringify(fx.audit.mock.calls)).not.toContain('synthetic-secret-client')
  expect(fx.loadRecord).not.toHaveBeenCalled();expect(fx.ground).not.toHaveBeenCalled();expect(fx.generateText).not.toHaveBeenCalled()
 })
 it('holds malformed but supplied client ID rather than treating it as no patient',async()=>{
  await expect(dispatch(actor as never,{agentKey:'agent',input:'synthetic',clientId:''})).rejects.toThrow('استشر الصيدلي')
  expect(fx.from.mock.calls).toEqual([['air_kernel_calls']])
 })
 it('clinical input without verified source handoff executes no provider/record/tool',async()=>{
  await expect(dispatch(actor as never,{agentKey:'agent',input:'ما جرعة الدواء؟'})).rejects.toThrow('الصيدلي')
  expect(fx.ground).not.toHaveBeenCalled();expect(fx.generateText).not.toHaveBeenCalled();expect(fx.volition).not.toHaveBeenCalled();expect(fx.tool).not.toHaveBeenCalled()
 })
 it.each(['pharmacy_assistant','pharmacist','pharmacist_agent','medical-ai'])('medical profile %s holds bare brand text regardless of lexical risk',async agentKey=>{
  await expect(dispatch(actor as never,{agentKey,input:'SyntheticBrand'})).rejects.toThrow('الصيدلي')
  expect(fx.generateText).not.toHaveBeenCalled();expect(fx.volition).not.toHaveBeenCalled();expect(fx.tool).not.toHaveBeenCalled()
 })
 it('nonclinical deep operational call retains functionality without reusable memory or raw Q/A learning',async()=>{
  const result=await dispatch(actor as never,{agentKey:'agent',input:'synthetic report',tier:'deep'})
  expect(result.output).toBe(output)
  expect(fx.generateText).toHaveBeenCalledTimes(1)
  expect(fx.volition).toHaveBeenCalledTimes(1)
  expect(JSON.stringify([fx.generateText.mock.calls,fx.volition.mock.calls])).not.toContain('legacy-other-actor-private-context')
  expect(fx.memoryBlock).not.toHaveBeenCalled();expect(fx.remember).not.toHaveBeenCalled()
  expect(fx.loadRecord).not.toHaveBeenCalled();expect(fx.rememberClient).not.toHaveBeenCalled();expect(fx.ground).not.toHaveBeenCalled()
 })
})
