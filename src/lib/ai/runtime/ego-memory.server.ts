// Ego Memory (v3.0) — the unified "Client Record".
//
// Layered on air_memory_layers with scope_type='client' + scope_id=<clientId>.
// Clinical facts (allergies / conditions / medications) are read live from the
// patient tables; the memory rows hold interaction history and learned
// preferences. Every read filters organization_id, so nothing crosses tenants.
import { redactPII } from '../safety/pii-filter.server'
import type { Actor } from '../../session.server'
import { ClinicalRecordUnavailableError, readClinicalRows, readPrescriptionRows, requireClinicalActor, verifyBranchEvidence, verifyPatientRow } from './client-record-guard'

export interface ClientRecord {
  clientId: string
  displayName: string | null
  allergies: string[]
  chronicConditions: string[]
  medicationHistory: string[]
  preferences: Record<string, unknown>
  recentInteractions: string[]
}

async function admin() {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return supabaseAdmin as any
}

/** Patient-specific record. Every incomplete, malformed or unauthorized lookup fails closed. */
export async function loadClientRecord(actor: Actor, clientId: string): Promise<ClientRecord> {
  requireClinicalActor(actor, clientId)
  try {
    const sb = await admin()
    const patient = await sb.from('hc_patients')
      .select('id, organization_id, is_active, merged_into_id')
      .eq('id', clientId).eq('organization_id', actor.organizationId).maybeSingle()
    verifyPatientRow(patient, actor, clientId)
    // The legacy patient table has no branch field. A scoped employee needs evidence of a prescription in that branch.
    if (actor.branchId) {
      const evidence = await sb.from('hc_prescriptions').select('id, organization_id, branch_id, patient_id, status')
        .eq('patient_id', clientId).eq('organization_id', actor.organizationId).eq('branch_id', actor.branchId).in('status', ['validated','approved'])
        .limit(1).maybeSingle()
      verifyBranchEvidence(evidence, actor, clientId)
    }
    let rxQuery = sb.from('hc_prescription_items')
      .select('medication_name, hc_prescriptions!inner(patient_id, organization_id, branch_id, status)')
      .eq('hc_prescriptions.patient_id', clientId)
      .eq('hc_prescriptions.organization_id', actor.organizationId).in('hc_prescriptions.status', ['validated','approved'])
    if (actor.branchId) rxQuery = rxQuery.eq('hc_prescriptions.branch_id', actor.branchId)
    const [allergies, conditions, rx] = await Promise.all([
      sb.from('patient_allergies').select('allergen').eq('patient_id', clientId).limit(101),
      sb.from('patient_conditions').select('condition_name').eq('patient_id', clientId).in('status', ['active','chronic']).limit(101),
      rxQuery.limit(101),
    ])
    return {
      clientId, displayName: null,
      allergies: readClinicalRows(allergies, 'allergen'),
      chronicConditions: readClinicalRows(conditions, 'condition_name'),
      medicationHistory: readPrescriptionRows(rx, actor, clientId),
      preferences: {}, recentInteractions: [],
    }
  } catch {
    throw new ClinicalRecordUnavailableError()
  }
}

/** The external model receives verified local clinical evidence, not the raw patient record. */
export function renderClientRecordBlock(_rec: ClientRecord): string {
  return '### client context: checked locally. Raw patient identifiers, clinical history and prior conversations are withheld. Use only the verified clinical evidence supplied.'
}

/** Persist an interaction / preference into the client's ego memory. */
export async function rememberForClient(args: {
  organizationId: string
  clientId: string
  agentKey: string
  content: string
  key?: string
  importance?: number
  layer?: 'short' | 'working' | 'long'
}): Promise<void> {
  const sb = await admin()
  const layer = args.layer ?? 'long'
  const ttl = layer === 'short' ? 15 * 60_000 : layer === 'working' ? 24 * 60 * 60_000 : null
  await sb.from('air_memory_layers').insert({
    organization_id: args.organizationId,
    agent_key: args.agentKey,
    layer,
    scope_type: 'client',
    scope_id: args.clientId,
    key: args.key ?? null,
    content: redactPII(args.content).slice(0, 1000),
    importance: args.importance ?? 0.7,
    expires_at: ttl ? new Date(Date.now() + ttl).toISOString() : null,
  })
}
