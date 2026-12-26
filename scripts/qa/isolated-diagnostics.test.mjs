import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { evidence, isolatedEnv, loopbackOnly, SUITES } from './isolated-diagnostics.mjs'
const root=resolve('/tmp/synthetic-checkout')
function receipt(){
  return {success:true,numPassedTests:SUITES.length,numFailedTests:0,numTotalTests:SUITES.length,numPendingTests:0,numTodoTests:0,
    testResults:SUITES.map(id=>({name:resolve(root,'tests',id),assertionResults:[{fullName:'synthetic unique assertion',status:'passed'}]}))}
}
test('exact passing suite coverage',()=>assert.equal(evidence(receipt(),0,root).status,'verified_in_isolation'))
test('missing suite is held',()=>{const r=receipt();r.testResults.pop();assert.equal(evidence(r,0,root).status,'held')})
test('unapproved suite or masquerading path is held',()=>{const r=receipt();r.testResults[0].name=resolve('/tmp/other/tests',SUITES[0]);assert.equal(evidence(r,0,root).reason,'unexpected_suite')})
test('duplicate suite is held',()=>{const r=receipt();r.testResults[1]=r.testResults[0];assert.equal(evidence(r,0,root).reason,'unexpected_suite')})
test('skip cannot count as success',()=>{const r=receipt();r.testResults[0].assertionResults[0].status='skipped';assert.equal(evidence(r,0,root).reason,'unverified_case_status')})
test('duplicate case cannot count twice',()=>{const r=receipt();r.testResults[0].assertionResults.push(r.testResults[0].assertionResults[0]);assert.equal(evidence(r,0,root).reason,'duplicate_or_unnamed_case')})
test('false counters rejected',()=>{const r=receipt();r.numPassedTests++;assert.equal(evidence(r,0,root).reason,'inconsistent_counts')})
test('failed process cannot pass',()=>assert.equal(evidence(receipt(),1,root).status,'held'))
test('failure is sanitized, no raw names or details',()=>{
  const r=receipt();r.success=false;r.numPassedTests--;r.numFailedTests++;
  r.testResults[0].assertionResults[0]={fullName:'sensitive synthetic name',status:'failed',failureMessages:['sensitive synthetic details']};
  const sanitized=evidence(r,1,root);assert.equal(sanitized.failed,1);assert.equal(sanitized.status,'held');assert.equal(JSON.stringify(sanitized).includes('sensitive'),false)
})
test('allowlisted environment only, no inherited provider or production credentials',()=>{
  const env=isolatedEnv('/tmp/fakehome','/usr/bin')
  assert.deepEqual(Object.keys(env).sort(),['PATH','HOME','TMPDIR','XDG_CONFIG_HOME','XDG_CACHE_HOME','CI','NODE_ENV','SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY'].sort())
  assert.equal(env.SUPABASE_URL,'http://127.0.0.1:54321');assert.equal(env.SUPABASE_SERVICE_ROLE_KEY,'synthetic-qa-only')
})

test('container guard requires exactly the loopback interface',()=>{
  assert.equal(loopbackOnly('Inter-| Receive\n lo: 0 0'),true)
  assert.equal(loopbackOnly('Inter-| Receive\n lo: 0 0\n eth0: 0 0'),false)
  assert.equal(loopbackOnly('Interface list unavailable'),false)
})
