import { describe, expect, it } from 'vitest'
import { parsePriceReviewPreview } from '../src/lib/sbdma-price-preview'
const jobId='30000000-0000-4000-8000-000000000003'
const row={rowId:'10000000-0000-4000-8000-000000000001',productId:'20000000-0000-4000-8000-000000000001',rowIndex:0,beforePrice:10,proposedPrice:12.5}
const valid={jobId,sourceName:'fixture',approvalRecorded:false,rows:[row]}
describe('independent read-only review response',()=>{
 it('accepts complete read-only data',()=>expect(parsePriceReviewPreview(valid,jobId)).toEqual(valid))
 it('rejects approval claims',()=>expect(()=>parsePriceReviewPreview({...valid,approvalRecorded:true},jobId)).toThrow())
 it('rejects unrelated job',()=>expect(()=>parsePriceReviewPreview(valid,row.rowId)).toThrow())
 it('rejects duplicate products and rows',()=>expect(()=>parsePriceReviewPreview({...valid,rows:[row,row]},jobId)).toThrow())
 it('rejects skipped row index',()=>expect(()=>parsePriceReviewPreview({...valid,rows:[{...row,rowIndex:1}]},jobId)).toThrow())
 it('rejects invalid price and extra privileged metadata',()=>{
  expect(()=>parsePriceReviewPreview({...valid,rows:[{...row,proposedPrice:0}]},jobId)).toThrow()
  expect(()=>parsePriceReviewPreview({...valid,secret:'fixture'},jobId)).toThrow()
 })
})
