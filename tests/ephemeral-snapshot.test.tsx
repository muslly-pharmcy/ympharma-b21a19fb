// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SNAPSHOT_TTL_MS,useEphemeralSnapshot } from '@/hooks/useEphemeralSnapshot'
afterEach(()=>{cleanup();vi.useRealTimers()})
describe('ephemeral scoped data',()=>{
  it('expires the snapshot and requires a newly authorized server read',async()=>{
    vi.useFakeTimers()
    const load=vi.fn().mockResolvedValueOnce('allowed').mockRejectedValueOnce(new Error('revoked'))
    const {result}=renderHook(()=>useEphemeralSnapshot(load))
    await act(async()=>{await result.current.refresh()})
    expect(result.current.data).toBe('allowed')
    act(()=>{vi.advanceTimersByTime(SNAPSHOT_TTL_MS)})
    expect(result.current.data).toBeNull()
    await act(async()=>{await result.current.refresh()})
    expect(result.current.data).toBeNull()
    expect(result.current.error).toBe(true)
  })
  it('ignores a late response from before focus invalidation',async()=>{
    let settle:(v:string)=>void=()=>{}
    const load=vi.fn(()=>new Promise<string>(resolve=>{settle=resolve}))
    const {result}=renderHook(()=>useEphemeralSnapshot(load))
    let pending:Promise<void>|undefined
    act(()=>{pending=result.current.refresh()})
    act(()=>{window.dispatchEvent(new Event('focus'))})
    await act(async()=>{settle('previous scope');await pending})
    expect(result.current.data).toBeNull()
    expect(result.current.loading).toBe(false)
  })
  it('does not re-expose old data on same account after an authorization failure',async()=>{
    const load=vi.fn().mockResolvedValueOnce('wide scope').mockRejectedValueOnce(new Error('narrowed'))
    const {result}=renderHook(()=>useEphemeralSnapshot(load))
    await act(async()=>{await result.current.refresh()})
    expect(result.current.data).toBe('wide scope')
    act(()=>{window.dispatchEvent(new Event('blur'))})
    expect(result.current.data).toBeNull()
    await act(async()=>{await result.current.refresh()})
    expect(result.current.error).toBe(true)
    expect(result.current.data).toBeNull()
  })
  it('coalesces rapid refresh calls before React commits the loading state',async()=>{
    let settle:(v:string)=>void=()=>{}
    const load=vi.fn(()=>new Promise<string>(resolve=>{settle=resolve}))
    const {result}=renderHook(()=>useEphemeralSnapshot(load))
    const pending:Promise<void>[]=[]
    act(()=>{pending.push(result.current.refresh());pending.push(result.current.refresh())})
    expect(load).toHaveBeenCalledOnce()
    await act(async()=>{settle('one snapshot');await Promise.all(pending)})
    expect(result.current.data).toBe('one snapshot')
  })
  it('never restores an expired response even after a new successful refresh',async()=>{
    vi.useFakeTimers()
    let settle:(v:string)=>void=()=>{}
    const load=vi.fn().mockImplementationOnce(()=>new Promise<string>(resolve=>{settle=resolve})).mockResolvedValueOnce('new scope')
    const {result}=renderHook(()=>useEphemeralSnapshot(load))
    let pending:Promise<void>|undefined
    act(()=>{pending=result.current.refresh()})
    act(()=>{vi.advanceTimersByTime(SNAPSHOT_TTL_MS)})
    await act(async()=>{await result.current.refresh()})
    expect(result.current.data).toBe('new scope')
    await act(async()=>{settle('expired previous scope');await pending})
    expect(result.current.data).toBe('new scope')
  })

})
