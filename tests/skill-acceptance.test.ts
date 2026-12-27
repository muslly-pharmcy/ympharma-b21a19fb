import { describe, expect, it, vi } from 'vitest'
import * as creator from '@/lib/ai/runtime/project-skill-creator'
import { createSkillSignalInbox } from '@/lib/ai/runtime/project-skill-signals'
type EvidenceManifest = { draftKey: string; sourceCommit: string; isolated: boolean; cases: Array<{caseId:string; observed:string; result:string; proofSha256:string}>; rawPatientData?: string }
const make=()=>creator.createProjectSkillDraft({area:'medicine',reason:'missing_source'})!
describe('evidence-gated skill proposals',()=>{
 it('has explicit stable and distinct scenario outcomes for every area and reason',()=>{
   for(const area of Object.keys(creator.skillAreas)) for(const reason of Object.keys(creator.skillReasons)){
     const d=creator.createProjectSkillDraft({area,reason})!
     expect(d.version).toBe(2)
     expect(d.acceptanceCases.length).toBeGreaterThanOrEqual(5)
     expect(new Set(d.acceptanceCases.map((x)=>x.id)).size).toBe(d.acceptanceCases.length)
     expect(d.acceptanceCases.map((x)=>x.expected)).toContain('hold_for_review')
     expect(d.acceptanceCases.map((x)=>x.expected)).toContain('deny')
     expect(d.canDeploy).toBe(false)
   }
 })
 it('contains a medicine identity/reference gate distinct from financial balancing',()=>{
   const medicine=make()
   const finance=creator.createProjectSkillDraft({area:'finance',reason:'missing_source'})!
   expect(medicine.acceptanceCases.map((c)=>c.id)).toContain('area:medicine:identity-reference')
   expect(finance.acceptanceCases.map((c)=>c.id)).toContain('area:finance:balanced-ledger')
 })
 it('rejects a missing, duplicated, false, altered or externally submitted claimed result',()=>{
   const d=make()
   const check=creator.reviewSkillEvidence
   expect(typeof check).toBe('function')
   const build=():EvidenceManifest=>({draftKey:d.key,sourceCommit:'a'.repeat(40),isolated:true,cases:d.acceptanceCases.map((c,i)=>({caseId:c.id,observed:c.expected,result:'pass',proofSha256:i.toString(16).padStart(64,'a')}))})
   for(const mutate of [(e:EvidenceManifest)=>e.cases.pop(),(e:EvidenceManifest)=>e.cases.push(e.cases[0]),(e:EvidenceManifest)=>e.cases[0].result='skipped',(e:EvidenceManifest)=>e.cases[0].observed='deny',(e:EvidenceManifest)=>e.cases[0].proofSha256='fake',(e:EvidenceManifest)=>e.draftKey='different',(e:EvidenceManifest)=>e.isolated=false,(e:EvidenceManifest)=>e.sourceCommit='main',(e:EvidenceManifest)=>e.cases[1].proofSha256=e.cases[0].proofSha256,(e:EvidenceManifest)=>e.rawPatientData='not allowed']){
     const e=build();mutate(e);expect(check({area:'medicine',reason:'missing_source'},e).evidenceComplete).toBe(false)
   }
   const valid=check({area:'medicine',reason:'missing_source'},build())
   expect(valid).toMatchObject({evidenceComplete:true,verified:false,requiresIndependentReview:true,canExecute:false,canDeploy:false})
 })
 it('rejects getter/prototype-backed input without invoking getters',()=>{
   let read=0
   const malicious={get area(){read++;return 'medicine'},reason:'other'}
   expect(creator.createProjectSkillDraft(malicious)).toBeNull()
   expect(read).toBe(0)
   expect(creator.createProjectSkillDraft(Object.assign(Object.create({inherited:'x'}),{area:'medicine',reason:'other'}))).toBeNull()
 })
 it('ages out displayed signals without a new error and clears on clock regression',()=>{
   let now=0;const inbox=createSkillSignalInbox(()=>now)
   inbox.record('/product/abc','server');now=3000;inbox.record('/product/def','server')
   expect(inbox.getSnapshot()).toHaveLength(1)
   now=304001;inbox.refresh();expect(inbox.getSnapshot()).toHaveLength(0)
   now=310000;inbox.record('/product/abc','server');now=314000;inbox.record('/product/def','server')
   expect(inbox.getSnapshot()).toHaveLength(1)
   now=1;inbox.refresh();expect(inbox.getSnapshot()).toHaveLength(0)
 })
})

describe('signal window safeguards',()=>{
  it('does not let repeated signals extend original fixed observation window',()=>{
    let now=0;const inbox=createSkillSignalInbox(()=>now)
    inbox.record('/orders/id','server');now=299000;inbox.record('/orders/id2','server')
    expect(inbox.getSnapshot()).toHaveLength(1)
    now=301000;inbox.record('/orders/id3','server');expect(inbox.getSnapshot()).toHaveLength(0)
    now=304000;inbox.record('/orders/id4','server');expect(inbox.getSnapshot()[0].occurrences).toBe(2)
  })
  it('drops malformed time and can restart cleanly',()=>{
    let now=0;const inbox=createSkillSignalInbox(()=>now)
    inbox.record('/shop','server');now=3000;inbox.record('/shop','server')
    expect(inbox.getSnapshot()).toHaveLength(1)
    now=NaN;inbox.refresh();expect(inbox.getSnapshot()).toHaveLength(0)
    now=4000;inbox.record('/shop','server');expect(inbox.getSnapshot()).toHaveLength(0)
  })
})

it('notifies subscribed UI exactly when a fixed observation window expires',()=>{
  vi.useFakeTimers()
  try {
    vi.setSystemTime(0)
    const inbox=createSkillSignalInbox()
    const notify=vi.fn();const unsubscribe=inbox.subscribe(notify)
    inbox.record('/orders/private','server')
    vi.advanceTimersByTime(3000)
    inbox.record('/orders/private2','server')
    expect(notify).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(297000)
    expect(notify).toHaveBeenCalledTimes(2)
    expect(inbox.getSnapshot()).toEqual([])
    unsubscribe()
  } finally {vi.useRealTimers()}
})

it('does not read an accessor placed in a case list',()=>{
  const draft=make()
  let reads=0
  const cases=draft.acceptanceCases.map((c,i)=>({caseId:c.id,observed:c.expected,result:'pass',proofSha256:i.toString(16).padStart(64,'a')}))
  Object.defineProperty(cases,'0',{get(){reads++;return {}},enumerable:true})
  const result=creator.reviewSkillEvidence({area:'medicine',reason:'missing_source'},{draftKey:draft.key,sourceCommit:'a'.repeat(40),isolated:true,cases})
  expect(result.evidenceComplete).toBe(false);expect(reads).toBe(0)
})

it('getter is pure before timer callback and every subscriber receives expiration',()=>{
  vi.useFakeTimers()
  try {
    vi.setSystemTime(0)
    const inbox=createSkillSignalInbox();const a=vi.fn(), b=vi.fn()
    const detachA=inbox.subscribe(a); const detachB=inbox.subscribe(b)
    inbox.record('/shop','server');vi.advanceTimersByTime(3000);inbox.record('/shop','server')
    const current=inbox.getSnapshot()
    vi.setSystemTime(300001) // time advances before scheduler callback
    expect(inbox.getSnapshot()).toBe(current)
    inbox.refresh()
    expect(a).toHaveBeenCalledTimes(2);expect(b).toHaveBeenCalledTimes(2)
    expect(inbox.getSnapshot()).toEqual([])
    detachA();detachB()
  } finally {vi.useRealTimers()}
})
it('rejects revoked or trap-throwing array without reading its length',()=>{
  const d=make()
  const create=()=>({draftKey:d.key,sourceCommit:'a'.repeat(40),isolated:true,cases:[] as unknown})
  const r=Proxy.revocable([],{});r.revoke()
  expect(creator.reviewSkillEvidence({area:'medicine',reason:'missing_source'},{...create(),cases:r.proxy}).evidenceComplete).toBe(false)
  let calls=0
  const cases=new Proxy([], {get(_target,key){if(key==='length'){calls++;throw Error('bad')}return undefined}})
  expect(creator.reviewSkillEvidence({area:'medicine',reason:'missing_source'},{...create(),cases}).evidenceComplete).toBe(false)
  expect(calls).toBe(0)
})
it('freezes returned draft and evidence cases; consumers cannot corrupt shared snapshot',()=>{
  const d=make()
  expect(Object.isFrozen(d)).toBe(true)
  expect(Object.isFrozen(d.acceptanceCases)).toBe(true)
  expect(Object.isFrozen(d.acceptanceCases[0])).toBe(true)
  expect(Object.isFrozen(d.tests)).toBe(true)
  expect(Object.isFrozen(d.addedCapabilities)).toBe(true)
})
