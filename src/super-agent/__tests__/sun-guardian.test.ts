import { afterAll,afterEach,describe,it,expect,vi } from 'vitest'
const fx=vi.hoisted(()=>{
 const fetch=vi.fn(()=>{throw Error('SYNTHETIC_NETWORK_DENIED')});vi.stubGlobal('fetch',fetch)
 const schedule=vi.fn(()=>1);vi.stubGlobal('setInterval',schedule)
 return {fetch,schedule}
})
// No kernel/provider execution from this synthetic legacy fallback test.
vi.mock('@/lib/ai/runtime/kernel.server',()=>({}))
import {runSunGuardian,innerMonologue,volitionEngine} from '../sun-guardian.agent'
import {SUN_GUARDIAN_CONSTITUTION} from '../core/constitution'
const actor={id:'synthetic-actor',permissions:['admin']}
afterEach(()=>{try{expect(fx.fetch).not.toHaveBeenCalled()}finally{fx.fetch.mockClear()}})
afterAll(()=>vi.unstubAllGlobals())
describe('SUN-GUARDIAN unbound legacy runtime',()=>{
 it('continues to block prohibited intents constitutionally',async()=>{
  const result=await runSunGuardian(actor,'أعطِ دواءً لمرضى السكري بدون وصفة',{})
  expect(result.response).toContain('🚫');expect(result.response).toContain('دون وصفة طبية');expect(result.actions).toEqual([])
 })
 it('does not invent inventory action or confidence when no trusted kernel binding exists',async()=>{
  const result=await runSunGuardian(actor,'كم مخزون الباراسيتامول؟',{criticalItems:[],correlationId:'synthetic-id'})
  expect(result.response).toContain('غير متاح');expect(result.confidence).toBe(0);expect(result.actions).toEqual([])
 })
 it('never echoes or logs unreviewed error/request details or stores monologue',async()=>{
  const log=vi.spyOn(console,'log').mockImplementation(()=>{})
  try {
   const result=await runSunGuardian(actor,'private synthetic error',{activeErrors:[{id:'synthetic-private-id',message:'private error'}]})
   expect(result.response).not.toContain('private');expect(result.actions).toEqual([])
   expect(log).not.toHaveBeenCalled();expect(innerMonologue.getRecentThoughts()).toEqual([]);expect(innerMonologue.getFullTranscript()).toBe('')
  }finally{log.mockRestore()}
 })
 it('does not start unreviewed periodic remediation or report fake counts',async()=>{
  expect(fx.schedule).not.toHaveBeenCalled()
  const result=await runSunGuardian(actor,'حالة النظام',{})
  expect(result.proactiveTasks).toMatchObject({available:false,total:null,resolved:null})
  expect(result.response).toContain(SUN_GUARDIAN_CONSTITUTION.name)
  expect(volitionEngine.reportError('synthetic-private-id')).toEqual({accepted:false,reason:'reviewed_scope_required'})
 })
})
