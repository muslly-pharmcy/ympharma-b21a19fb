import { describe, expect, it } from 'vitest'
import { rollbackPrompt, validateApprovedPrompt } from '../src/lib/ai/runtime/prompt-registry.server'
const valid={key:'test',version:1,status:'approved',system_prompt:'test prompt',guardrails:{},output_schema:null,rollback_version:null,approved_by:null,approved_at:null,evaluation_score:null}
describe('exact approved prompt',()=>{
 it('allows only an approved exact non-empty version',()=>expect(validateApprovedPrompt('test',valid)).toEqual(valid))
 it('rejects draft/deprecated/unknown or wrong key',()=>{
  for(const p of [{...valid,status:'draft'},{...valid,status:'deprecated'},{...valid,status:null},{...valid,key:'other'},{...valid,version:0},{...valid,system_prompt:' '}])expect(()=>validateApprovedPrompt('test',p)).toThrow('approved exact version required')
 })
 it('rejects rollback without immutable historical content',async()=>{await expect(rollbackPrompt('test')).rejects.toThrow('immutable reviewed historical prompt')})
})
