// Clinical RAG (v3.0) — grounds clinical answers in the Clinical Engine
// (allergy / interaction / dose / contraindication / pregnancy / renal / hepatic)
// instead of the model's own recollection. The engine is advisory: it never
// blocks a write, but its output is injected into the prompt and echoed to the
// caller so every clinical statement carries verifiable evidence.
import type { ClinicalCheckInput, ClinicalWarning } from '@/domain/clinical/types'
import type { ClientRecord } from './ego-memory.server'

export interface ClinicalGrounding {
  ran: boolean
  providerId: string | null
  warnings: ClinicalWarning[]
  highestSeverity: ClinicalWarning['severity'] | null
  confidence: 'verified' | 'partial' | 'unverified'
  block: string
}

const SEVERITY_ORDER: Array<ClinicalWarning['severity']> = ['critical', 'high', 'moderate', 'low', 'info']

const EMPTY: ClinicalGrounding = {
  ran: false,
  providerId: null,
  warnings: [],
  highestSeverity: null,
  confidence: 'unverified',
  block: '',
}

/** Extract candidate drug mentions from free text using the client's history. */
export function extractDrugMentions(input: string, record: ClientRecord | null): string[] {
  const text = (input ?? '').toLowerCase()
  const known = record?.medicationHistory ?? []
  const fromHistory = known.filter((m) => m && text.includes(m.toLowerCase()))
  return Array.from(new Set(fromHistory)).slice(0, 12)
}

/**
 * Run the clinical engine for a client + a set of drug names.
 * Fail-soft: an engine error degrades to `unverified`, never throwing into the
 * kernel's happy path.
 */
export async function groundClinically(args: {
  record: ClientRecord | null
  drugNames: string[]
}): Promise<ClinicalGrounding> {
  const { record, drugNames } = args
  if (!record || drugNames.length === 0) return EMPTY

  const input: ClinicalCheckInput = {
    patient: {
      patientId: record.clientId,
      ageYears: null,
      sex: null,
      weightKg: null,
      pregnant: null,
      breastfeeding: null,
      renalFunctionEgfr: null,
      hepaticImpairment: null,
      knownAllergies: record.allergies.map((substance) => ({ substance, code: null })),
      activeConditions: record.chronicConditions.map((label) => ({ label, code: null })),
    },
    drugs: drugNames.map((name, idx) => ({
      itemId: `mention-${idx}`,
      productId: null,
      code: null,
      name,
    })),
  }

  try {
    const { runClinicalCheck } = await import('@/lib/clinical/engine.server')
    const res = await runClinicalCheck(input, 'local-db')
    const highest = SEVERITY_ORDER.find((s) => res.warnings.some((w) => w.severity === s)) ?? null
    return {
      ran: true,
      providerId: res.providerId,
      warnings: res.warnings,
      highestSeverity: highest,
      confidence: 'partial', // The built-in provider lacks full reviewed dosage, contraindication and other clinical coverage.
      block: '', // Unreviewed provider text is never injected into an external model.
    }
  } catch (err) {
    console.warn('[clinical-rag] engine failed:', (err as Error).message)
    return EMPTY
  }
}
