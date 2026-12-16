import { describe, expect, it } from 'vitest'
import { attachCurrentNameCandidates, findReferenceAliases, type ReferenceAlias } from '@/lib/ai/catalog-reference-discovery'

const alias: ReferenceAlias = {
  productId: '10000000-0000-4000-a000-000000000000',
  catalogArabic: 'إكزامل ٤٠٠ ملجم',
  catalogEnglish: 'Example 400 mg',
  referenceTitle: 'Example Brand 400 MG',
}

describe('catalogue reference name discovery', () => {
  it('resolves exact Arabic and English spelling variants without changing strength', () => {
    expect(findReferenceAliases('اكزامل 400 ملجم', [alias])).toEqual([alias])
    expect(findReferenceAliases('Example Brand 400 mg', [alias])).toEqual([alias])
    expect(findReferenceAliases('اكزامل 200 ملجم', [alias])).toEqual([])
    expect(findReferenceAliases('Example', [alias])).toEqual([])
  })
  it('quarantines shipped reference links, including cross-form Omol links', () => {
    expect(findReferenceAliases('OMOL 500MG TABLET')).toEqual([])
    expect(findReferenceAliases('اومول شراب 100مل')).toEqual([])
    expect(findReferenceAliases('PROFINAL 400 mg film-coated tablets')).toEqual([])
  })
  it('retains multiple candidates without choosing one', () => {
    const plus = {...alias, productId: '20000000-0000-4000-a000-000000000000', referenceTitle: 'Different reference'}
    expect(findReferenceAliases('اكزامل 400 ملجم', [alias, plus])).toHaveLength(2)
  })
  it('does not return a missing or renamed catalogue card, or any clinical claim', () => {
    expect(attachCurrentNameCandidates([alias], [])).toEqual([])
    expect(attachCurrentNameCandidates([alias], [{ id: alias.productId, name_ar: 'اسم تغير', name_en: alias.catalogEnglish }])).toEqual([])
    const [candidate] = attachCurrentNameCandidates([alias], [{ id: alias.productId, name_ar: alias.catalogArabic, name_en: alias.catalogEnglish }])
    expect(candidate?.clinicalVerified).toBe(false)
    expect(candidate?.status).toBe('discovery_only')
    expect(candidate?.guidePath).toContain('#medication-guide')
    expect(candidate).not.toHaveProperty('ingredient')
    expect(candidate).not.toHaveProperty('dosage')
    expect(candidate).not.toHaveProperty('interactions')
  })
})
