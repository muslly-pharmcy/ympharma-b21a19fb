// Review-only boundary for the legacy global daily executive report.
// Source tables and archived rows lack verified organization/branch ownership.
// A configured destination or global app role cannot establish that ownership.
import { requireLegacyCrmAdministrator, type LegacyCrmActor } from '@/lib/integrations/google-sheets/legacy-admin.server'

export type LegacyDailyReportHold = {
  disposition: 'held_unverified_scope'
  report: null
  emailQueued: false
  whatsappUrl: null
  archiveSaved: false
}

// Do not fabricate zero totals, generate a report, read legacy data, or resolve
// a recipient while scope, source semantics and destination consent are unknown.
function heldReport(): LegacyDailyReportHold {
  return {
    disposition: 'held_unverified_scope',
    report: null,
    emailQueued: false,
    whatsappUrl: null,
    archiveSaved: false,
  }
}

export async function buildDailyReport(): Promise<LegacyDailyReportHold> {
  return heldReport()
}

export async function dispatchDailyReport(): Promise<LegacyDailyReportHold> {
  return heldReport()
}

export async function previewDailyReportForActor(context: LegacyCrmActor) {
  await requireLegacyCrmAdministrator(context)
  return buildDailyReport()
}

export async function sendDailyReportForActor(context: LegacyCrmActor) {
  await requireLegacyCrmAdministrator(context)
  return dispatchDailyReport()
}

// Sun Core's legacy status endpoint reads the same unscoped health source.
// No missing samples should be represented as idle/healthy.
export async function getLegacyPlanetaryStatusForActor(context: LegacyCrmActor) {
  await requireLegacyCrmAdministrator(context)
  return { disposition: 'held_unverified_scope' as const, modules: null }
}
