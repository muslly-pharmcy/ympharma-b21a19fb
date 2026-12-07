import { z } from 'zod'
const schema = z.object({ poId: z.string().uuid(), code: z.string(), reused: z.boolean(), linesCreated: z.number().int().min(1).max(5000) }).strict()
export function parseAtomicOcrDraftResponse(raw: unknown, jobId: string) {
  const result = schema.parse(raw)
  if (result.code !== 'PO-OCR-' + jobId.toLowerCase()) throw new Error('Invalid atomic draft response')
  return result
}
