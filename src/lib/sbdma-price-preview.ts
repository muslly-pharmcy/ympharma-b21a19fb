import { z } from 'zod'
const positivePrice = z.number().finite().positive().max(99999999.99)
const schema = z.object({
  jobId: z.string().uuid(), sourceName: z.string().max(200), approvalRecorded: z.literal(false),
  rows: z.array(z.object({
    rowId: z.string().uuid(), productId: z.string().uuid(), rowIndex: z.number().int().nonnegative(),
    beforePrice: z.number().finite().nullable(), proposedPrice: positivePrice,
  }).strict()).min(1).max(5000),
}).strict()
export function parsePriceReviewPreview(raw: unknown, jobId: string) {
  const result = schema.parse(raw)
  if (result.jobId !== jobId.toLowerCase()) throw new Error('Wrong review job')
  for (const key of ['rowId', 'productId', 'rowIndex'] as const) {
    if (new Set(result.rows.map(row => row[key])).size !== result.rows.length) throw new Error('Duplicate review row')
  }
  const indices = result.rows.map(row => row.rowIndex).sort((a,b) => a-b)
  if (indices.some((n,i) => n !== i)) throw new Error('Incomplete review rows')
  return result
}
export type PriceReviewPreview = ReturnType<typeof parsePriceReviewPreview>
