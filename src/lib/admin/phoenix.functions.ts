// Safe compatibility endpoints: explicit not-tested phases, no operational side effects.
import { createServerFn } from '@tanstack/react-start'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { PHOENIX_PHASES } from './diagnostic-status'

export const phoenixProbeKernel = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const { readDiagnosticPhase } = await import('./diagnostics-boundary.server')
    return readDiagnosticPhase(context,'kernel')
  })
export const phoenixProbeConnectivity = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const { readDiagnosticPhase } = await import('./diagnostics-boundary.server')
    return readDiagnosticPhase(context,'connectivity')
  })
export const phoenixProbeSchema = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const { readDiagnosticPhase } = await import('./diagnostics-boundary.server')
    return readDiagnosticPhase(context,'schema')
  })
export const phoenixProbeIndexes = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const { readDiagnosticPhase } = await import('./diagnostics-boundary.server')
    return readDiagnosticPhase(context,'indexes')
  })
export const phoenixProbeRls = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const { readDiagnosticPhase } = await import('./diagnostics-boundary.server')
    return readDiagnosticPhase(context,'rls')
  })
export const phoenixProbeStorage = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const { readDiagnosticPhase } = await import('./diagnostics-boundary.server')
    return readDiagnosticPhase(context,'storage')
  })
export const phoenixProbeFefo = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const { readDiagnosticPhase } = await import('./diagnostics-boundary.server')
    return readDiagnosticPhase(context,'fefo')
  })
export const phoenixProbeAi = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const { readDiagnosticPhase } = await import('./diagnostics-boundary.server')
    return readDiagnosticPhase(context,'ai')
  })
export const phoenixProbeAuth = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const { readDiagnosticPhase } = await import('./diagnostics-boundary.server')
    return readDiagnosticPhase(context,'auth')
  })
export const phoenixProbePerformance = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const { readDiagnosticPhase } = await import('./diagnostics-boundary.server')
    return readDiagnosticPhase(context,'performance')
  })
export const phoenixProbeGoldenPath = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const { readDiagnosticPhase } = await import('./diagnostics-boundary.server')
    return readDiagnosticPhase(context,'golden')
  })

export const getPhoenixDiagnosticReport = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const { readDiagnosticReport } = await import('./diagnostics-boundary.server')
    return readDiagnosticReport(context,PHOENIX_PHASES)
  })
