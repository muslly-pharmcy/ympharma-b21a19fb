import { describe, expect, it } from 'vitest'
import { parseAtomicOcrDraftResponse } from '../src/lib/ocr-draft-rpc-response'
const job = '10000000-0000-4000-8000-000000000001'
const valid = { poId: '20000000-0000-4000-8000-000000000001', code: 'PO-OCR-' + job, linesCreated: 1, reused: false }
describe('atomic draft response', () => {
  it('accepts new draft', () => expect(parseAtomicOcrDraftResponse(valid, job)).toEqual(valid))
  it('accepts idempotent retry', () => expect(parseAtomicOcrDraftResponse({ ...valid, reused: true }, job).reused).toBe(true))
  it('rejects foreign job code', () => expect(() => parseAtomicOcrDraftResponse({ ...valid, code: 'PO-OCR-other' }, job)).toThrow())
  it('rejects malformed response', () => {
    for (const bad of [null, {}, { ...valid, poId: 'bad' }, { ...valid, linesCreated: 0 }, { ...valid, linesCreated: 5001 }, { ...valid, reused: 'true' }, { ...valid, extra: true }]) {
      expect(() => parseAtomicOcrDraftResponse(bad, job)).toThrow()
    }
  })
})
