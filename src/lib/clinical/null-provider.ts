// Default provider used until an external knowledge base is wired in.
// Reports unavailability, never a completed empty clinical check.

import type { DrugKnowledgeProvider } from '@/domain/clinical/types'

const unavailable = { async check(): Promise<never> { throw new Error('CLINICAL_NOT_EVALUATED') } }

export const nullProvider: DrugKnowledgeProvider = {
  id: 'null',
  displayName: 'No Provider (advisory disabled)',
  allergy: unavailable,
  interaction: unavailable,
  dose: unavailable,
  contraindication: unavailable,
  pregnancy: unavailable,
  renal: unavailable,
  hepatic: unavailable,
}
