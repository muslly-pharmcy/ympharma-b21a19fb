import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { verifyAttestation } from './diagnostics-source-attestation.mjs'

const ROOT = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '../..'))
export const SUITES = Object.freeze([
  'legacy-diagnostics-boundary.test.ts', 'diagnostic-status-panel.test.tsx', 'diagnostic-no-store.test.ts',
  'analytics-scope.test.ts', 'ephemeral-snapshot.test.tsx', 'telemetry-boundary.test.ts',
  'checkout-inquiry-policy.test.ts', 'client-credential-boundary.test.ts',
  'whatsapp-inbound-boundary.test.ts', 'daily-report-boundary.test.ts',
  'pwa-cache-boundary.test.ts',
])
export const INVENTORY = Object.freeze(JSON.parse(readFileSync(new URL('./diagnostics-case-inventory.json',import.meta.url),'utf8')))
export function caseInventory(names){return {count:names.length,caseNamesSha256:createHash('sha256').update(JSON.stringify([...names].sort())).digest('hex')}}
export function evidence(raw, exitCode, root = ROOT, inventory = INVENTORY.suites) {
  const results = raw?.testResults
  const blank = (reason) => ({ status: 'held', reason, passed: 0, failed: 0, suites: [] })
  if (!Array.isArray(results) || results.length !== SUITES.length) return blank('suite_coverage_unknown')
  const seen = new Set(), rows = []
  for (const result of results) {
    const id = typeof result?.name === 'string' ? basename(result.name) : ''
    if (!SUITES.includes(id) || seen.has(id) || resolve(result.name) !== resolve(root, 'tests', id)) return blank('unexpected_suite')
    seen.add(id)
    const cases = result.assertionResults
    if (!Array.isArray(cases) || cases.length === 0 || !cases.every(c => c.status === 'passed' || c.status === 'failed')) return blank('unverified_case_status')
    if (new Set(cases.map(c => c.fullName)).size !== cases.length || cases.some(c => typeof c.fullName !== 'string' || !c.fullName)) return blank('duplicate_or_unnamed_case')
    const actualCases=caseInventory(cases.map(c=>c.fullName)),expected=inventory[id]
    if(!expected||actualCases.count!==expected.count||actualCases.caseNamesSha256!==expected.caseNamesSha256)return blank('case_inventory_mismatch')
    const passed = cases.filter(c => c.status === 'passed').length
    const failed = cases.length - passed
    rows.push({ id, passed, failed })
  }
  const passed = rows.reduce((n,r) => n+r.passed,0), failed = rows.reduce((n,r) => n+r.failed,0)
  if (raw.numPassedTests !== passed || raw.numFailedTests !== failed ||
      raw.numTotalTests !== passed+failed || raw.numPendingTests !== 0 || raw.numTodoTests !== 0) return blank('inconsistent_counts')
  if (exitCode !== 0 || raw.success !== true || failed !== 0) return { status: 'held', reason: 'test_failure', passed, failed, suites: rows }
  return { status: 'verified_in_isolation', reason: null, passed, failed, suites: rows }
}

export function isolatedEnv(home, path) {
  return { PATH:path, HOME:home, TMPDIR:home, XDG_CONFIG_HOME:home, XDG_CACHE_HOME:home,
    CI:'true', NODE_ENV:'test', SUPABASE_URL:'http://127.0.0.1:54321',
    SUPABASE_PUBLISHABLE_KEY:'synthetic-qa-only', SUPABASE_ANON_KEY:'synthetic-qa-only',
    SUPABASE_SERVICE_ROLE_KEY:'synthetic-qa-only' }
}
export function loopbackOnly(netDev) {
  const interfaces=netDev.split('\n').filter(l=>l.includes(':')).map(l=>l.split(':')[0].trim())
  return interfaces.length===1 && interfaces[0]==='lo'
}
function run() {
  const out = resolve(ROOT, 'test-results/isolated-diagnostics')
  const scratch = mkdtempSync(resolve(tmpdir(), 'musally-isolated-'))
  let result = {status:'held',reason:'isolation_unavailable',passed:0,failed:0,suites:[]}
  let stage='dotenv_guard'
  let networkNamespace = false
  let source = null
  let attestation = null
  let suiteSha256 = {}
  try {
    if (readdirSync(ROOT).some(name => /^\.env(?:$|\.)/.test(name) && name !== '.env.example')) throw new Error('env_file')
    stage='source_path_guard'
    const project = realpathSync(ROOT)
    if (!SUITES.every(id => realpathSync(resolve(ROOT,'tests',id)).startsWith(project+sep))) throw new Error('suite_path')
    stage='dependency_guard'
    const vitest = realpathSync(resolve(ROOT,'node_modules/vitest/vitest.mjs'))
    if (!vitest.startsWith(realpathSync(resolve(ROOT,'node_modules'))+sep)) throw new Error('dependency_path')
    suiteSha256 = Object.fromEntries(SUITES.map(id => [id,createHash('sha256').update(readFileSync(resolve(ROOT,'tests',id))).digest('hex')]))
    stage='case_inventory_source_guard'
    if(Object.keys(INVENTORY.suites).length!==SUITES.length||SUITES.some(id=>suiteSha256[id]!==INVENTORY.suites[id]?.fileSha256)||Object.values(INVENTORY.suites).reduce((n,s)=>n+s.count,0)!==INVENTORY.total)throw Error('case_inventory_source')
    const env = isolatedEnv(scratch,dirname(process.execPath)+':/usr/bin:/bin')
    const sha = spawnSync('git',['rev-parse','HEAD'],{cwd:ROOT,env,encoding:'utf8',timeout:5000})
    const top=spawnSync('git',['rev-parse','--show-toplevel'],{cwd:ROOT,env,encoding:'utf8',timeout:5000})
    const tracked=spawnSync('git',['diff','--quiet','HEAD','--'],{cwd:ROOT,env,timeout:5000})
    if (sha.status===0 && top.status===0 && resolve(top.stdout.trim())===ROOT && tracked.status===0 && /^[a-f0-9]{40}$/.test(sha.stdout.trim())) source=sha.stdout.trim()
    // Local runner creates a kernel network namespace. The CI container
    // is launched with --network=none and all capabilities dropped.
    stage='namespace_guard'
    const inside=process.argv.length===3&&process.argv[2]==='--inside-network-isolated-container'
    if (process.argv.length>2&&!inside) throw new Error('invalid_mode')
    if(inside) {
      stage='checkout_attestation_guard'
      attestation=verifyAttestation(ROOT,process.env.DIAGNOSTIC_SOURCE_COMMIT,process.env.DIAGNOSTIC_SOURCE_ATTESTATION_SHA256)
      source=attestation.commit
      stage='namespace_guard'
      const status=readFileSync('/proc/self/status','utf8')
      if(!loopbackOnly(readFileSync('/proc/self/net/dev','utf8')) ||
          process.getuid()===0 || !/^CapEff:\s*0+$/m.test(status) ||
          !/^CapPrm:\s*0+$/m.test(status) || !/^NoNewPrivs:\s*1$/m.test(status)) throw new Error('network_namespace')
    } else {
      const probe = spawnSync('unshare',['-Urn','--',process.execPath,'-e',
        "const fs=require('node:fs');const n=fs.readFileSync('/proc/self/net/dev','utf8');const i=n.split('\\n').filter(l=>l.includes(':')).map(l=>l.split(':')[0].trim());if(i.length!==1||i[0]!=='lo')process.exit(1);process.stdout.write('isolated')"],
        {cwd:ROOT,env,encoding:'utf8',timeout:5000})
      if(probe.status!==0||probe.stdout!=='isolated')throw new Error('network_namespace')
    }
    networkNamespace=true
    stage='subprocess_report'
    const rawPath=resolve(scratch,'raw.json')
    const args=[vitest,'run','--config','scripts/qa/diagnostics.vitest.config.ts',...SUITES.map(id=>'tests/'+id),'--reporter=json','--outputFile',rawPath]
    const child=inside
      ?spawnSync(process.execPath,args,{cwd:ROOT,env,encoding:'utf8',timeout:180000,maxBuffer:1024*1024})
      :spawnSync('unshare',['-Urn','--',process.execPath,...args],{cwd:ROOT,env,encoding:'utf8',timeout:180000,maxBuffer:1024*1024})
    if (!existsSync(rawPath)) throw new Error('report_missing')
    result=evidence(JSON.parse(readFileSync(rawPath,'utf8')),child.status)
    if(result.status==='verified_in_isolation'&&!attestation)result.status='verified_in_isolation_local'
  } catch {
    result.reason=stage
    // No raw exception, test names, provider response, credential or stack is exported.
  } finally { rmSync(scratch,{recursive:true,force:true}) }
  mkdirSync(out,{recursive:true})
  const declaredCheckoutCommit=/^[a-f0-9]{40}$/.test(process.env.DIAGNOSTIC_SOURCE_COMMIT??'')?process.env.DIAGNOSTIC_SOURCE_COMMIT:null
  const report={schema:1,sourceCommit:source,declaredCheckoutCommit,attestation,caseInventoryTotal:INVENTORY.total,suiteSha256,networkNamespaceProbe:networkNamespace,
    scope:'synthetic_only',productionReadiness:'not_tested',...result}
  writeFileSync(resolve(out,'evidence.json'),JSON.stringify(report,null,2)+'\n')
  // Draft only: a failing suite ID (not arbitrary error text) is the task input.
  const draft={status:result.status.startsWith('verified_in_isolation')?'no_repair_indicated':'draft_requires_review',reason:result.reason,
    suites:result.suites.filter(r=>r.failed>0).map(r=>r.id),
    allowedNextStep:'reproduce in isolation, propose source patch, test and request review',
    forbidden:['production writes','permission changes','external provider calls','automatic deployment']}
  writeFileSync(resolve(out,'repair-skill-draft.json'),JSON.stringify(draft,null,2)+'\n')
  process.stdout.write(JSON.stringify({status:result.status,passed:result.passed,failed:result.failed,networkNamespace,reason:result.reason})+'\n')
  if(!result.status.startsWith('verified_in_isolation'))process.exitCode=1
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) run()
