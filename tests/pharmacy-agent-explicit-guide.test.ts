import { describe, expect, it } from 'vitest'
import { explicitGuideProductId } from '@/lib/ai/explicit-guide-product-id'
import { resolveReviewedGuide, type PublicGuideProduct, type ReviewedGuide } from '@/lib/ai/product-guide-policy'

const productId = '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const sameNameOtherPack = '22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const selected: PublicGuideProduct = {
  id: productId, status: 'approved', is_public: true,
  active_ingredients: ['مادة اختبار'], strength: '2.5 وحدة اختبار', dosage_form: 'أقراص',
  manufacturer: 'مصنع اختبار', barcode: '00000001234567',
}
const reference: ReviewedGuide = {
  productId, ingredient: 'مادة اختبار', strength: '2.5 وحدة اختبار', form: 'أقراص',
  manufacturer: 'مصنع اختبار', barcode: '00000001234567', reviewedBy: 'Synthetic reviewer',
  reviewedOn: '2026-12-16', marketEvidence: { market: 'YE', localLeafletMatched: true, evidenceId: 'synthetic' },
  sourceUrl: 'https://dailymed.nlm.nih.gov/dailymed/synthetic-only', summary: 'شرح اختبار اصطناعي فقط',
  dosage: [], interactions: [],
}

describe('pharmacy agent explicit reviewed guide flow', () => {
  it('binds a chosen product card to one exact synthetic reference', () => {
    const id = explicitGuideProductId('https://muslly.com/product/' + productId + '#medication-guide')
    expect(id).toBe(productId)
    expect(resolveReviewedGuide({ ...selected, id: id! }, [reference])?.sourceUrl).toBe(reference.sourceUrl)
  })
  it('rejects names, other host, query strings, or a missing exact id', () => {
    for (const value of ['مادة اختبار', 'https://example.test/product/' + productId, '/product/' + productId + '?data=private', '/product/']) {
      expect(explicitGuideProductId(value)).toBeNull()
    }
  })
  it('does not infer a match when ID, strength, form, manufacturer, barcode, or publication differ', () => {
    for (const row of [
      { ...selected, id: sameNameOtherPack }, { ...selected, strength: '25 وحدة اختبار' },
      { ...selected, dosage_form: 'شراب' }, { ...selected, manufacturer: 'مصنع آخر' },
      { ...selected, barcode: null }, { ...selected, is_public: false },
    ]) {
      expect(resolveReviewedGuide(row, [reference])).toBeNull()
    }
    expect(resolveReviewedGuide(selected, [])).toBeNull()
    expect(resolveReviewedGuide(selected, [reference, reference])).toBeNull()
  })
})
