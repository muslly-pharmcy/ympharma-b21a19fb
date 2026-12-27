// Clinical source binding is unavailable. A caller-supplied ClientRecord is
// not authorization; do not derive identities, medication mentions, or pass
// patient identifiers/allergies/conditions/interactions to any provider.
// Callers must handle unverified evidence with an explicit clinician handoff.
import type { ClinicalWarning } from '@/domain/clinical/types'
import type { ClientRecord } from './ego-memory.server'

export interface ClinicalGrounding {
  ran: boolean
  providerId: string | null
  warnings: ClinicalWarning[]
  highestSeverity: ClinicalWarning['severity'] | null
  confidence: 'verified' | 'partial' | 'unverified'
  block: string
}

export function extractDrugMentions(_input: string, _record: ClientRecord | null): string[] {
  return []
}

export async function groundClinically(_args: {
  record: ClientRecord | null
  drugNames: string[]
}): Promise<ClinicalGrounding> {
  // Fresh result per call; never reuse a mutable cross-request object.
  return { ran: false, providerId: null, warnings: [], highestSeverity: null, confidence: 'unverified', block: '' }
}
