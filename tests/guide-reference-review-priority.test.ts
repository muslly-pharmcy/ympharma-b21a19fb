import {describe,it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {reviewSummary, missingReferenceFields} from '../src/lib/guide-reference-review-summary'

describe('review-only guide summary',()=>{
  const counts = {total:13925,invalid_name:2,new_reference_only:13894,review_name_or_conflicting_fields:29,exact_reference_fields_review:0,available_reference:6182,missing_or_nonpositive:7740,conflict:3,verified_identity:0,auto_publish:0}
  it('uses observed exact counts and separates reference price from identity/publishing',async()=>{
    const result=await reviewSummary(async key=>counts[key])
    expect(result).toEqual(counts)
  })
  it('rejects missing count rather than report fake zero',async()=>{
    await expect(reviewSummary(async key=>key==='total'?null:counts[key])).rejects.toThrow()
  })
  it('rejects inconsistent partition counts',async()=>{
    await expect(reviewSummary(async key=>key==='total'?13924:counts[key])).rejects.toThrow()
  })
  it('rejects impossible positive verification count',async()=>{
    await expect(reviewSummary(async key=>key==='verified_identity'?13926:counts[key])).rejects.toThrow()
  })
  it('identifies missing fields including whitespace, without inferring identity',()=>{
    expect(missingReferenceFields({name:'Drug',scientific_name:' ',manufacturer:null,concentration:'1mg',packaging:'  '})).toEqual(['scientific_name','manufacturer','packaging'])
  })
  it('ensures enum filtering and summary are tied to existing scope and flags are not raw row fields',()=>{
    const source=readFileSync(new URL('../src/lib/guide-reference-review.functions.ts',import.meta.url),'utf8')
    expect(source).toContain("decision: z.enum(")
    expect(source).toContain("query.eq('decision',data.decision)")
    expect(source).toContain("readGuideReferenceSummary")
    expect(source).toContain("head:true")
    expect(source).toContain(".select('source_id'")
    expect(source).not.toMatch(/\.select\([^)]*raw_source/)
  })
})
