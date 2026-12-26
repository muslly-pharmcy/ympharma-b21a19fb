import { describe,expect,it,vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { applyPrivateSnapshotHeader } from '@/lib/security/private-snapshot-header'

describe('sensitive snapshot header contract',()=>{
  it('sets strict cache policy with the actual shared function',()=>{
    const set=vi.fn()
    applyPrivateSnapshotHeader(set)
    expect(set).toHaveBeenCalledExactlyOnceWith('Cache-Control','private, no-store')
  })
  it.each(['phoenix','titanos'])('all %s compatibility handlers apply header before scoped authorization',name=>{
    const code=readFileSync('src/lib/admin/'+name+'.functions.ts','utf8')
    const handlers=code.split('.handler(async ({context}) => {').slice(1)
    expect(handlers.length).toBe(name==='phoenix'?12:6)
    for(const handler of handlers){
      expect(handler.indexOf('applyPrivateSnapshotHeader(setResponseHeader)')).toBeGreaterThanOrEqual(0)
      expect(handler.indexOf('applyPrivateSnapshotHeader(setResponseHeader)')).toBeLessThan(handler.indexOf("import('./diagnostics-boundary.server')"))
    }
  })
  it('analytics applies no-store before resolving the actor on all legacy and current endpoints',()=>{
    const code=readFileSync('src/lib/analytics.functions.ts','utf8')
    expect(code.indexOf('applyPrivateSnapshotHeader(setResponseHeader)')).toBeLessThan(code.indexOf('await getActor()'))
    const handlers=code.split('.handler(async').slice(1)
    expect(handlers).toHaveLength(7)
    expect(handlers.every(h=>h.includes('await authorized()'))).toBe(true)
  })
})
