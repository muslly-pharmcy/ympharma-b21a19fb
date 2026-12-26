import { describe,expect,it,vi } from 'vitest'

const mocks=vi.hoisted(()=>({header:vi.fn(),deny:vi.fn(),core:vi.fn()}))
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>({
  middleware:()=>({handler:(fn:unknown)=>fn}),
  validator:()=>({handler:(fn:unknown)=>fn}),
  handler:(fn:unknown)=>fn,
})}))
vi.mock('@tanstack/react-start/server',()=>({setResponseHeader:mocks.header}))
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}))
vi.mock('@/lib/admin/diagnostics-boundary.server',()=>({readDiagnosticPhase:mocks.deny,readDiagnosticReport:mocks.deny}))
vi.mock('@/lib/session.server',()=>({getActor:mocks.deny,requirePermission:mocks.core}))
import { getScopedAnalyticsSnapshot } from '@/lib/analytics.functions'
import { getPhoenixDiagnosticReport } from '@/lib/admin/phoenix.functions'
import { getTitanosDiagnosticReport } from '@/lib/admin/titanos.functions'
describe('sensitive snapshot response headers',()=>{
  it.each([['analytics',getScopedAnalyticsSnapshot],['phoenix',getPhoenixDiagnosticReport],['titanos',getTitanosDiagnosticReport]])('sets no-store even for denied %s response',async(_name,fn)=>{
    mocks.header.mockClear()
    mocks.deny.mockReset().mockRejectedValue(new Error('denied'))
    await expect((fn as unknown as (v:unknown)=>Promise<unknown>)({context:{}})).rejects.toThrow()
    expect(mocks.header).toHaveBeenCalledExactlyOnceWith('Cache-Control','private, no-store')
    expect(mocks.header.mock.invocationCallOrder[0]).toBeLessThan(mocks.deny.mock.invocationCallOrder[0])
  })
})
