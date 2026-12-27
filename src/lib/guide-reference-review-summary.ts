// Summary counters describe one protected, sealed reference batch, never sellable stock.
export const decisionStates = ['invalid_name','review_name_or_conflicting_fields','exact_reference_fields_review','new_reference_only'] as const
export const referencePriceStates = ['available_reference','missing_or_nonpositive','conflict'] as const
export const summaryKeys = ['total', ...decisionStates, ...referencePriceStates, 'verified_identity','auto_publish'] as const
export type SummaryKey = typeof summaryKeys[number]
export type ReviewSummary = Record<SummaryKey, number>

export async function reviewSummary(countRows: (key: SummaryKey) => Promise<number|null>): Promise<ReviewSummary> {
  const results = await Promise.all(summaryKeys.map(async key => {
    const count = await countRows(key)
    if (count == null || !Number.isSafeInteger(count) || count < 0) throw new Error('تعذر التحقق من إحصاء المراجع')
    return [key,count] as const
  }))
  const summary = Object.fromEntries(results) as ReviewSummary
  const {total} = summary
  if (decisionStates.reduce((sum,key)=>sum+summary[key],0)!==total ||
      referencePriceStates.reduce((sum,key)=>sum+summary[key],0)!==total ||
      summary.verified_identity>total || summary.auto_publish>total) {
    throw new Error('إحصاء المراجع غير متسق')
  }
  return summary
}
const referenceFields = ['name','scientific_name','manufacturer','concentration','packaging'] as const
type ReferenceField = typeof referenceFields[number]
export function missingReferenceFields(row: Record<ReferenceField,string|null>) {
  return referenceFields.filter(field=>!row[field]?.trim())
}
