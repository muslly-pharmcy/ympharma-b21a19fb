import {beforeEach,afterEach,describe,expect,it,vi} from 'vitest'
const {from,insert,select,single,generateText}=vi.hoisted(()=>({from:vi.fn(),insert:vi.fn(),select:vi.fn(),single:vi.fn(),generateText:vi.fn()}))
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{from}}))
vi.mock('ai',()=>({generateText}))
import {dispatch} from '@/lib/ai/runtime/kernel.server'
import type {Actor} from '@/lib/session.server'
const actor:Actor={organizationId:'11111111-1111-4111-8111-111111111111',userId:'22222222-2222-4222-8222-222222222222',branchId:null,roles:[],orgRole:'pharmacist',correlationId:'qa',ip:null,userAgent:null}
beforeEach(()=>{vi.resetAllMocks();vi.stubEnv('LOVABLE_API_KEY','synthetic-only');from.mockImplementation((table:string)=>{if(table!=='air_kernel_calls')throw Error('Unexpected record or agent access '+table);return {insert}});insert.mockReturnValue({select});select.mockReturnValue({single});single.mockResolvedValue({data:{id:'synthetic-audit-id'},error:null})})
afterEach(()=>vi.unstubAllEnvs())
describe('patient-specific external dispatcher boundary',()=>{
 it.each(['ما جرعة الدواء؟','synthetic administrative question',''])('denies patient-linked input before provider, tool or record access',async(input)=>{
  await expect(dispatch(actor,{agentKey:'synthetic',input,clientId:'33333333-3333-4333-8333-333333333333',tier:'deep'})).rejects.toThrow('استشر الصيدلي')
  expect(from.mock.calls).toEqual([['air_kernel_calls']]);expect(generateText).not.toHaveBeenCalled()
  expect(insert).toHaveBeenCalledWith(expect.objectContaining({allowed:false,policy_key:'patient_external_generation_blocked'}))
  expect(JSON.stringify(insert.mock.calls)).not.toContain('33333333-3333')
 })
 it('denies even malformed supplied patient ID without requiring a provider key',async()=>{
  vi.stubEnv('LOVABLE_API_KEY','')
  await expect(dispatch(actor,{agentKey:'synthetic',input:'synthetic',clientId:''})).rejects.toThrow('استشر الصيدلي');expect(generateText).not.toHaveBeenCalled();expect(from.mock.calls).toEqual([['air_kernel_calls']])
 })
})
