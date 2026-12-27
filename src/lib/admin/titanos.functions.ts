// Safe compatibility endpoints: explicit not-tested phases, no operational side effects.
import { createServerFn } from '@tanstack/react-start'
import { applyPrivateSnapshotHeader } from '@/lib/security/private-snapshot-header'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { TITANOS_PHASES } from './diagnostic-status'

export const titanosProbeEnv = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const {setResponseHeader}=await import('@tanstack/react-start/server')
    applyPrivateSnapshotHeader(setResponseHeader)
    const { readDiagnosticPhase } = await import('./diagnostics-boundary.server')
    return readDiagnosticPhase(context,'connectivity')
  })
export const titanosCheckSchema = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const {setResponseHeader}=await import('@tanstack/react-start/server')
    applyPrivateSnapshotHeader(setResponseHeader)
    const { readDiagnosticPhase } = await import('./diagnostics-boundary.server')
    return readDiagnosticPhase(context,'schema')
  })
export const titanosCheckRls = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const {setResponseHeader}=await import('@tanstack/react-start/server')
    applyPrivateSnapshotHeader(setResponseHeader)
    const { readDiagnosticPhase } = await import('./diagnostics-boundary.server')
    return readDiagnosticPhase(context,'rls')
  })
export const titanosCheckFefo = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const {setResponseHeader}=await import('@tanstack/react-start/server')
    applyPrivateSnapshotHeader(setResponseHeader)
    const { readDiagnosticPhase } = await import('./diagnostics-boundary.server')
    return readDiagnosticPhase(context,'fefo')
  })
export const titanosCheckAi = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const {setResponseHeader}=await import('@tanstack/react-start/server')
    applyPrivateSnapshotHeader(setResponseHeader)
    const { readDiagnosticPhase } = await import('./diagnostics-boundary.server')
    return readDiagnosticPhase(context,'ai')
  })

export const getTitanosDiagnosticReport = createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const {setResponseHeader}=await import('@tanstack/react-start/server')
    applyPrivateSnapshotHeader(setResponseHeader)
    const { readDiagnosticReport } = await import('./diagnostics-boundary.server')
    return readDiagnosticReport(context,TITANOS_PHASES)
  })
