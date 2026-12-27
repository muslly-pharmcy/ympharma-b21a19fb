import { beforeEach, describe, expect, it, vi } from 'vitest'
const query=vi.hoisted(()=>({select:vi.fn(),eq:vi.fn(),is:vi.fn(),order:vi.fn(),limit:vi.fn(),insert:vi.fn(),maybeSingle:vi.fn()}))
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{from:vi.fn(()=>query)}}))
import {recall,remember} from '@/lib/ai/runtime/memory-manager.server'
beforeEach(()=>{vi.resetAllMocks();for(const k of ['select','eq','is','order','insert'] as const)query[k].mockReturnValue(query)})
describe('agent memory isolation',()=>{
 it('queries explicitly agent-scoped records and rejects unexpected patient records',async()=>{
  query.limit.mockResolvedValueOnce({data:[{scope_type:'client',scope_id:'synthetic-patient',content:'private'}],error:null})
  await expect(recall('org-a','agent-a','working')).rejects.toThrow('Agent memory scope unavailable')
  expect(query.eq).toHaveBeenCalledWith('scope_type','agent');expect(query.is).toHaveBeenCalledWith('scope_id',null)
 })
 it('does not convert failed storage to empty memory',async()=>{query.limit.mockResolvedValueOnce({data:null,error:{message:'private'}});await expect(recall('org-a','agent-a','short')).rejects.toThrow('Agent memory scope unavailable')})
 it('explicitly writes agent scope, and fails if receipt absent',async()=>{query.maybeSingle.mockResolvedValue({data:null,error:null});await expect(remember({organizationId:'org-a',agentKey:'agent-a',layer:'short',content:'synthetic'})).rejects.toThrow('Agent memory write not confirmed');expect(query.insert).toHaveBeenCalledWith(expect.objectContaining({scope_type:'agent',scope_id:null}))})
})
