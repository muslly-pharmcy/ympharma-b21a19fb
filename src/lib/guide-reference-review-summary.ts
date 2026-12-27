// Summary counters describe one protected, sealed reference batch, never sellable stock.
export const decisionStates = ['invalid_name','review_name_or_conflicting_fields','exact_reference_fields_review','new_reference_only'] as const
export const referencePriceStates = ['available_reference','missing_or_nonpositive','conflict'] as const
export const summaryKeys = ['total', ...decisionStates, ...referencePriceStates, 'verified_identity','auto_publish'] as const
export type SummaryKey = typeof summaryKeys[number]
export type ReviewSummary = Record<SummaryKey, number>

export type ReviewIntegrityCode = 'COUNT_UNAVAILABLE' | 'COUNT_PARTITION_MISMATCH' | 'NON_REFERENCE_FLAGS' | 'EXPECTED_ROWS_MISMATCH'
export class GuideReferenceIntegrityError extends Error {
  constructor(public readonly code: ReviewIntegrityCode) {
    super('تعذر اعتماد سلامة دفعة المراجع: '+code)
    this.name = 'GuideReferenceIntegrityError'
  }
}
export async function reviewSummary(countRows: (key: SummaryKey) => Promise<number|null>, expectedRows?: number): Promise<ReviewSummary> {
  const results = await Promise.all(summaryKeys.map(async key => {
    let count: number|null
    try { count = await countRows(key) } catch { throw new GuideReferenceIntegrityError('COUNT_UNAVAILABLE') }
    if (count == null || !Number.isSafeInteger(count) || count < 0) throw new GuideReferenceIntegrityError('COUNT_UNAVAILABLE')
    return [key,count] as const
  }))
  const summary = Object.fromEntries(results) as ReviewSummary
  const {total} = summary
  if (decisionStates.reduce((sum,key)=>sum+summary[key],0)!==total ||
      referencePriceStates.reduce((sum,key)=>sum+summary[key],0)!==total) {
    throw new GuideReferenceIntegrityError('COUNT_PARTITION_MISMATCH')
  }
  if (summary.verified_identity!==0 || summary.auto_publish!==0) {
    throw new GuideReferenceIntegrityError('NON_REFERENCE_FLAGS')
  }
  if (expectedRows !== undefined && (!Number.isSafeInteger(expectedRows) || expectedRows<=0 || expectedRows!==total)) {
    throw new GuideReferenceIntegrityError('EXPECTED_ROWS_MISMATCH')
  }
  return summary
}
const referenceFields = ['name','scientific_name','manufacturer','concentration','packaging'] as const
type ReferenceField = typeof referenceFields[number]
export function missingReferenceFields(row: Record<ReferenceField,string|null>) {
  return referenceFields.filter(field=>!row[field]?.trim())
}
