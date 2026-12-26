import { describe, expect, it } from 'vitest'
import { createPasswordRecoveryGate } from '@/lib/auth/password-recovery-gate'

const href='https://staging.example.test/reset-password#type=recovery&access_token=synthetic-a&refresh_token=synthetic-r'
const session={access_token:'synthetic-a',user:{id:'fixture-user'},expires_at:Math.floor(Date.now()/1000)+3600}
describe('password recovery is based on an SDK-validated scoped callback',()=>{
  it('survives the SDK clearing the URL before React mounts',()=>{
    const gate=createPasswordRecoveryGate(href)
    expect(gate.getState()).toBe('pending')
    gate.observe('PASSWORD_RECOVERY',session)
    expect(gate.getState()).toBe('ready')
    expect(gate.isCurrent(session)).toBe(true)
  })
  it.each([
    'https://staging.example.test/reset-password',
    'https://staging.example.test/reset-password#type=recovery',
    'https://staging.example.test/reset-password#access_token=synthetic-a&refresh_token=synthetic-r',
    'https://staging.example.test/reset-password#type=signup&access_token=synthetic-a&refresh_token=synthetic-r',
    href+'&type=signup',href+'&access_token=other',href+'&error_code=expired',
    href.replace('/reset-password','/auth'),
  ])('does not authorize a non-recovery callback: %s',(input)=>{
    const gate=createPasswordRecoveryGate(input)
    gate.observe('PASSWORD_RECOVERY',session)
    expect(gate.getState()).toBe('invalid')
    expect(gate.isCurrent(session)).toBe(false)
  })
  it('does not confuse preexisting authenticated session with recovery',()=>{
    const gate=createPasswordRecoveryGate(href)
    gate.observe('INITIAL_SESSION',session)
    gate.observe('SIGNED_IN',session)
    expect(gate.getState()).toBe('pending')
    expect(gate.isCurrent(session)).toBe(false)
  })
  it('rejects recovery events carrying the wrong, missing or expired session',()=>{
    for(const s of [null,{...session,access_token:'different'},{...session,expires_at:1}]){
      const gate=createPasswordRecoveryGate(href)
      gate.observe('PASSWORD_RECOVERY',s)
      expect(gate.getState()).toBe('invalid')
    }
  })
  it('cannot use a ready grant for another account or another token',()=>{
    const gate=createPasswordRecoveryGate(href)
    gate.observe('PASSWORD_RECOVERY',session)
    expect(gate.isCurrent({...session,user:{id:'other'}})).toBe(false)
    gate.observe('SIGNED_IN',{...session,access_token:'different'})
    expect(gate.getState()).toBe('invalid')
    gate.observe('PASSWORD_RECOVERY',session)
    expect(gate.isCurrent(session)).toBe(false)
  })
  it('clears after sign-out and notifies subscribed React consumers',()=>{
    const gate=createPasswordRecoveryGate(href)
    const seen:string[]=[];const unsubscribe=gate.subscribe(()=>seen.push(gate.getState()))
    gate.observe('PASSWORD_RECOVERY',session)
    gate.observe('SIGNED_OUT',null)
    expect(seen).toEqual(['ready','invalid'])
    unsubscribe()
    gate.invalidate()
    expect(gate.isCurrent(session)).toBe(false)
  })
})
