// Legacy CRM → Sheets export boundary. Source requests remain in their original
// local tables. Their contract does not provide verified destination ownership,
// tenant/branch scope, scoped consent or a durable idempotent delivery receipt.
// Do not copy customer/health information into a secondary log or send/replay it.
import type { SheetRow } from './client.server'

export type CrmSource = 'registration' | 'order' | 'inquiry' | 'whatsapp'
export interface CrmSyncEvent extends SheetRow {
  source: CrmSource
}

export const CRM_EXPORT_HOLD = 'held_unverified_authorization' as const
type Hold = { disposition: typeof CRM_EXPORT_HOLD }

/** Compatibility entrypoint; source writes happen before this best-effort hook. */
export async function syncCrmEvent(_event: CrmSyncEvent): Promise<{ logged: boolean; synced: boolean } & Hold> {
  return { logged: false, synced: false, disposition: CRM_EXPORT_HOLD }
}

/** Legacy pending rows may already have been delivered; never replay them. */
export async function retryPendingCrmSync(_limit = 50): Promise<{ retried: number; synced: number; failed: number } & Hold> {
  return { retried: 0, synced: 0, failed: 0, disposition: CRM_EXPORT_HOLD }
}

/** A global registration scan is not an authorized export source. */
export async function syncNewRegistrations(_sinceHours = 48, _limit = 50): Promise<{ synced: number } & Hold> {
  return { synced: 0, disposition: CRM_EXPORT_HOLD }
}
