import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { createAttestation, verifyAttestation, ATTESTATION, sha256 } from './diagnostics-source-attestation.mjs'
import { evidence, caseInventory, isolatedEnv, loopbackOnly, SUITES } from './isolated-diagnostics.mjs'
const root=resolve('/tmp/synthetic-checkout')
const names=['synthetic unique assertion','synthetic second assertion']
const inventory=Object.fromEntries(SUITES.map(id=>[id,caseInventory(names)]))
function receipt(){
  return {success:true,numPassedTests:SUITES.length*2,numFailedTests:0,numTotalTests:SUITES.length*2,numPendingTests:0,numTodoTests:0,
    testResults:SUITES.map(id=>({name:resolve(root,'tests',id),assertionResults:names.map(fullName=>({fullName,status:'passed'}))}))}
}
const inspect=(raw,code)=>evidence(raw,code,root,inventory)
test('exact passing suite coverage',()=>assert.equal(inspect(receipt(),0).status,'verified_in_isolation'))
test('missing suite is held',()=>{const r=receipt();r.testResults.pop();assert.equal(inspect(r,0).status,'held')})
test('unapproved suite or masquerading path is held',()=>{const r=receipt();r.testResults[0].name=resolve('/tmp/other/tests',SUITES[0]);assert.equal(inspect(r,0).reason,'unexpected_suite')})
test('duplicate suite is held',()=>{const r=receipt();r.testResults[1]=r.testResults[0];assert.equal(inspect(r,0).reason,'unexpected_suite')})
test('skip cannot count as success',()=>{const r=receipt();r.testResults[0].assertionResults[0].status='skipped';assert.equal(inspect(r,0).reason,'unverified_case_status')})
test('duplicate case cannot count twice',()=>{const r=receipt();r.testResults[0].assertionResults.push(r.testResults[0].assertionResults[0]);assert.equal(inspect(r,0).reason,'duplicate_or_unnamed_case')})
test('false counters rejected',()=>{const r=receipt();r.numPassedTests++;assert.equal(inspect(r,0).reason,'inconsistent_counts')})
test('failed process cannot pass',()=>assert.equal(inspect(receipt(),1).status,'held'))
test('failure is sanitized, no raw names or details',()=>{
  const r=receipt();r.success=false;r.numPassedTests--;r.numFailedTests++;
  r.testResults[0].assertionResults[0]={fullName:names[0],status:'failed',failureMessages:['sensitive synthetic details']};
  const sanitized=inspect(r,1);assert.equal(sanitized.failed,1);assert.equal(sanitized.status,'held');assert.equal(JSON.stringify(sanitized).includes('sensitive'),false)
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

test('removed assertion with internally consistent counts is held',()=>{
 const r=receipt();r.testResults[0].assertionResults.pop();r.numPassedTests--;r.numTotalTests--;
 assert.equal(inspect(r,0).reason,'case_inventory_mismatch')
})
test('renamed assertion with same number of cases is held',()=>{
 const r=receipt();r.testResults[0].assertionResults[0].fullName='replacement assertion';
 assert.equal(inspect(r,0).reason,'case_inventory_mismatch')
})
function fixture(fn){
 const tmp=mkdtempSync(resolve(tmpdir(),'source-attest-fixture-')),src=resolve(tmp,'src'),stage=resolve(tmp,'stage')
 mkdirSync(src);mkdirSync(stage)
 const git=(...args)=>{const r=spawnSync('git',args,{cwd:src,encoding:'utf8'});assert.equal(r.status,0);return r.stdout.trim()}
 try{
  git('init','-q');writeFileSync(resolve(src,'source.ts'),'synthetic source bytes')
  writeFileSync(resolve(src,'.env'),'synthetic excluded placeholder');git('add','source.ts','.env')
  git('-c','user.name=Synthetic','-c','user.email=synthetic@example.invalid','commit','-qm','synthetic fixture')
  writeFileSync(resolve(src,'untracked.ts'),'should not copy')
  const a=createAttestation(src,stage);fn({src,stage,a})
 }finally{rmSync(tmp,{recursive:true,force:true})}
}
test('exact Git tree binds copied bytes and omits dotenv/untracked files',()=>fixture(({stage,a})=>{
 assert.equal(a.files,1);assert.equal(a.excludedCount,1);assert.equal(existsSync(resolve(stage,'.env')),false);assert.equal(existsSync(resolve(stage,'untracked.ts')),false)
 assert.equal(verifyAttestation(stage,a.commit,a.manifestSha256).files,1)
}))
test('changed copied source bytes fail attestation',()=>fixture(({stage,a})=>{
 writeFileSync(resolve(stage,'source.ts'),'altered');assert.throws(()=>verifyAttestation(stage,a.commit,a.manifestSha256),/source bytes mismatch/)
}))
test('extra copied source cannot be treated as verified',()=>fixture(({stage,a})=>{
 writeFileSync(resolve(stage,'extra.ts'),'untracked');assert.throws(()=>verifyAttestation(stage,a.commit,a.manifestSha256),/source coverage mismatch/)
}))
test('missing or wrong declared commit fails closed',()=>fixture(({stage,a})=>{
 assert.throws(()=>verifyAttestation(stage,null,a.manifestSha256),/missing trusted checkout/)
 assert.throws(()=>verifyAttestation(stage,'1'.repeat(40),a.manifestSha256),/invalid checkout manifest/)
}))
test('attestation modified after checkout cannot pass digest binding',()=>fixture(({stage,a})=>{
 const f=resolve(stage,ATTESTATION),m=JSON.parse(readFileSync(f,'utf8'));m.files[0].sha256=sha256('different');
 writeFileSync(f,JSON.stringify(m));assert.throws(()=>verifyAttestation(stage,a.commit,a.manifestSha256),/attestation digest mismatch/)
}))
