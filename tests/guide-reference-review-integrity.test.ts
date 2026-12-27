import { describe,it,expect } from 'vitest'
import { reviewSummary } from '../src/lib/guide-reference-review-summary'

const counts = {total:4,invalid_name:1,new_reference_only:2,review_name_or_conflicting_fields:1,exact_reference_fields_review:0,available_reference:2,missing_or_nonpositive:1,conflict:1,verified_identity:0,auto_publish:0}
describe('sealed reference integrity gate',()=>{
  it('accepts only consistent sealed reference-only counts',async()=>{
    await expect(reviewSummary(async key=>counts[key],4)).resolves.toEqual(counts)
  })
  it.each(['verified_identity','auto_publish'] as const)('quarantines any positive %s flag',async(flag)=>{
    await expect(reviewSummary(async key=>key===flag?1:counts[key],4)).rejects.toMatchObject({code:'NON_REFERENCE_FLAGS'})
  })
  it('quarantines observed total differing from the sealed expected size',async()=>{
    await expect(reviewSummary(async key=>counts[key],5)).rejects.toMatchObject({code:'EXPECTED_ROWS_MISMATCH'})
  })
  it('quarantines missing exact counts',async()=>{
    await expect(reviewSummary(async key=>key==='total'?null:counts[key],4)).rejects.toMatchObject({code:'COUNT_UNAVAILABLE'})
  })
  it('quarantines inconsistent status partitions',async()=>{
    await expect(reviewSummary(async key=>key==='available_reference'?3:counts[key],4)).rejects.toMatchObject({code:'COUNT_PARTITION_MISMATCH'})
  })
})
