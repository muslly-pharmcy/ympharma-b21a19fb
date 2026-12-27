import {afterAll,afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
const fx=vi.hoisted(()=>{
 const fetch=vi.fn(()=>{throw Error('SYNTHETIC_NETWORK_DENIED')});vi.stubGlobal('fetch',fetch)
 return {
  fetch,from:vi.fn(),audit:vi.fn(),runs:vi.fn(),generateText:vi.fn(),ground:vi.fn(),
  loadRecord:vi.fn(),renderRecord:vi.fn(),rememberClient:vi.fn(),memoryBlock:vi.fn(),remember:vi.fn(),
  volition:vi.fn(),tool:vi.fn(),prepare:vi.fn(),publicProjection:vi.fn(),budgetCheck:vi.fn(),budgetSettle:vi.fn(),provider:vi.fn(),evalRecord:vi.fn(),approval:vi.fn(),
 }
})
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{from:fx.from}}))
vi.mock('@/lib/backend/admin.server',()=>({supabaseAdmin:{from:fx.from}}))
vi.mock('ai',()=>({generateText:fx.generateText}))
vi.mock('@/lib/ai/runtime/kernel-write-receipt',()=>({requireKernelWriteReceipt:(receipt:{data:{id:string};error:unknown})=>{if(receipt.error||!receipt.data?.id)throw Error('missing receipt');return receipt.data.id}}))
vi.mock('@/lib/ai/gateway.server',()=>({createLovableAiGatewayProvider:fx.provider}))
vi.mock('@/lib/ai/tools.server',()=>({getTool:(key:string)=>({key,execute:fx.tool}),listTools:()=>[]}))
vi.mock('@/lib/ai/runtime/prompt-registry.server',()=>({loadApprovedPrompt:async()=>({system_prompt:'synthetic approved prompt'})}))
vi.mock('@/lib/ai/runtime/model-router',()=>({routeModel:()=>({model:'synthetic',estimatedCostPerMTokenCents:0})}))
vi.mock('@/lib/session.server',()=>({hasPermission:(_actor:unknown,permission:string)=>['ai.execute','catalog.read','inventory.read'].includes(permission)}))
vi.mock('@/lib/ai/runtime/tool-registry.server',async importOriginal=>{
 const actual=await importOriginal<typeof import('@/lib/ai/runtime/tool-registry.server')>()
 return {...actual,runToolWithPolicy:fx.tool,prepareRequestedKernelTools:fx.prepare.mockImplementation(actual.prepareRequestedKernelTools),reviewedPublicToolContext:fx.publicProjection}
})
vi.mock('@/lib/ai/runtime/capability-registry.server',()=>({CapabilityLookupError:class extends Error{},loadCapabilities:async(_org:string,agent_key:string)=>({agent_key,can_execute:true,can_call_tools:true,can_read:true,can_learn:true,allowed_domains:['catalog','inventory']}),requireCapability:()=>{}}))
vi.mock('@/lib/ai/runtime/safety-layer.server',()=>({preflight:async(_a:unknown,_c:unknown,input:string)=>({ok:true,redactedInput:input,decision:{allowed:true}})}))
vi.mock('@/lib/ai/runtime/budget-engine.server',()=>({checkBudgets:fx.budgetCheck,settleBudgets:fx.budgetSettle}))
vi.mock('@/lib/ai/runtime/evaluation-engine.server',()=>({recordEvaluation:fx.evalRecord}))
vi.mock('@/lib/ai/runtime/memory-manager.server',()=>({buildContextBlock:fx.memoryBlock,remember:fx.remember}))
vi.mock('@/lib/ai/runtime/ego-memory.server',()=>({loadClientRecord:fx.loadRecord,renderClientRecordBlock:fx.renderRecord,rememberForClient:fx.rememberClient}))
vi.mock('@/lib/ai/runtime/clinical-rag.server',()=>({groundClinically:fx.ground,extractDrugMentions:()=>['synthetic-drug']}))
vi.mock('@/lib/ai/runtime/volition.server',()=>({runVolition:fx.volition,minimumClinicalRisk:()=> 'low',renderVolitionDirective:()=> 'synthetic planner'}))
vi.mock('@/lib/ai/runtime/hitl.server',()=>({requestApproval:fx.approval,requiresApproval:()=>false}))
import {dispatch} from '@/lib/ai/runtime/kernel.server'
const actor={organizationId:'11111111-1111-4111-8111-111111111111',userId:'22222222-2222-4222-8222-222222222222',branchId:null,roles:[],orgRole:'pharmacist',correlationId:'synthetic-qa',ip:null,userAgent:null}
const receipt=(id:string)=>({select:()=>({single:async()=>({data:{id},error:null})})})
const output='synthetic unreviewed output'
beforeEach(()=>{
 vi.stubEnv('LOVABLE_API_KEY','synthetic-only')
 fx.from.mockImplementation((table:string)=>{
  if(table==='air_kernel_calls')return {insert:fx.audit}
  if(table==='air_agents')return {select:()=>({eq:(_column:string,key:string)=>({maybeSingle:async()=>({data:{key,prompt_key:'prompt',model:null,is_active:true,allowed_tools:['search_products','get_product_stock'],temperature:0,max_tokens:50},error:null})})})}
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
 it.each(['fast','balanced','deep','vision'] as const)('holds otherwise allowed nonclinical %s call before paid execution and raw storage',async tier=>{
  // Deliberately provide a syntactically valid-looking public metadata plan.
  // Even this must remain unexecuted until admission is actually bound.
  await expect(dispatch(actor as never,{agentKey:'agent',input:'synthetic private report',fromAgent:'synthetic private caller',tier,toolInputs:{search_products:{publicOnly:true,query:'synthetic private query',limit:5}}})).rejects.toMatchObject({code:'provider_admission_required'})
  expect(fx.prepare).toHaveBeenCalledTimes(1)
  expect(fx.prepare.mock.results[0].value).toMatchObject([{tool:{key:'search_products'},input:{query:'synthetic private query',publicOnly:true,limit:5}}])
  expect(fx.audit).toHaveBeenCalledWith(expect.objectContaining({allowed:false,policy_key:'provider_admission_required',denied_reason:'provider_admission_required',from_agent:null,to_agent:'agent',decision:{}}))
  const audits=JSON.stringify(fx.audit.mock.calls)
  for(const privateText of ['synthetic private report','synthetic private caller','synthetic private query',output,'legacy-other-actor-private-context']) expect(audits).not.toContain(privateText)
  for(const invoke of [fx.generateText,fx.volition,fx.tool,fx.publicProjection,fx.provider,fx.budgetCheck,fx.budgetSettle,fx.evalRecord,fx.approval,fx.runs,fx.memoryBlock,fx.remember,fx.loadRecord,fx.rememberClient,fx.ground]) expect(invoke).not.toHaveBeenCalled()
  expect(fx.from.mock.calls).toEqual([['air_agents'],['air_kernel_calls']])
 })
 it('rejects private tool scopes before provider admission without executing the tool',async()=>{
  await expect(dispatch(actor as never,{agentKey:'agent',input:'synthetic report',toolInputs:{get_product_stock:{product_id:'33333333-3333-4333-8333-333333333333'}}})).rejects.toMatchObject({code:'tool_scope_held'})
  expect(fx.tool).not.toHaveBeenCalled();expect(fx.provider).not.toHaveBeenCalled();expect(fx.runs).not.toHaveBeenCalled()
  expect(fx.audit).toHaveBeenCalledWith(expect.objectContaining({policy_key:'tool_authorization_required',denied_reason:'tool_scope_held'}))
 })
 it.each([undefined,null,{}, {approved:true,provider:'synthetic',tokens:100,costCents:1}, {approved:true,tokens:NaN,costCents:-1}])('never accepts a caller-supplied provider plan or API key as admission',async providerPlan=>{
  // Extra fields cannot supply trusted provider configuration or usage.
  const request={agentKey:'agent',input:'synthetic report',providerPlan}
  await expect(dispatch(actor as never,request)).rejects.toMatchObject({code:'provider_admission_required'})
  expect(fx.provider).not.toHaveBeenCalled();expect(fx.generateText).not.toHaveBeenCalled();expect(fx.runs).not.toHaveBeenCalled()
 })
 it('does not inspect a malicious provider plan getter or require any credential',async()=>{
  vi.stubEnv('LOVABLE_API_KEY','')
  const getter=vi.fn(()=>{throw Error('synthetic raw provider secret')})
  const request={agentKey:'agent',input:'synthetic report',get providerPlan(){return getter()}}
  await expect(dispatch(actor as never,request)).rejects.toMatchObject({code:'provider_admission_required'})
  expect(getter).not.toHaveBeenCalled();expect(fx.provider).not.toHaveBeenCalled()
 })
 it('continues to deny if fixed-code audit fails and does not leak the driver error',async()=>{
  fx.audit.mockImplementation(()=>{throw Error('synthetic sensitive audit error')})
  const warn=vi.spyOn(console,'warn').mockImplementation(()=>{})
  try {
   await expect(dispatch(actor as never,{agentKey:'agent',input:'synthetic report'})).rejects.toMatchObject({code:'provider_admission_required'})
   expect(warn).toHaveBeenCalledWith('[Kernel] denial audit not confirmed')
   expect(JSON.stringify(warn.mock.calls)).not.toContain('synthetic sensitive audit error')
   expect(fx.generateText).not.toHaveBeenCalled()
  } finally {warn.mockRestore()}
 })
})
