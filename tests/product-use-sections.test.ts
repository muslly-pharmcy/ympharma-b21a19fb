import { describe, it, expect } from 'vitest'
import { suggestUseSection } from '../src/lib/product-use-sections'
import { mapExcelRow } from '../src/lib/excel-row-mapping'

describe('store section suggested from how a product is used', () => {
  it('reads the use from the product name', () => {
    expect(suggestUseSection('شراب للسعال')).toBe('cold-flu')
    expect(suggestUseSection('سانولاك شراب ملين')).toBe('digestive')
    expect(suggestUseSection('بلاستر مقاس 2.5*5 كبير')).toBe('first-aid')
    expect(suggestUseSection('كريم واقي شمس')).toBe('skin-care')
    expect(suggestUseSection('فيتامين سي 1000')).toBe('vitamins')
    expect(suggestUseSection('صابون لايف بوي الاصفر')).toBe('hygiene')
    expect(suggestUseSection('حفاضات مولفيكس 4')).toBe('mother-baby')
    expect(suggestUseSection('باراسيتامول 500 مجم')).toBe('pain-fever')
  })

  it('leaves a product without a section when its name does not say what it is for', () => {
    expect(suggestUseSection('ازميكس شراب100مل')).toBeNull()
    expect(suggestUseSection('سيبروفين اقراص 750مجم')).toBeNull()
    expect(suggestUseSection('فتمين دي3 50000 - الرباط')).toBeNull()
    expect(suggestUseSection('بسكويت ملينا بالفواكه')).toBeNull()
  })

  it('never suggests a section for an injectable form or women care', () => {
    expect(suggestUseSection('باراسيتامول انفيوشن -الوطنية')).toBeNull()
    expect(suggestUseSection('كلافوراما فيال1جم')).toBeNull()
    expect(suggestUseSection('فيتامين ب12', 'امبول')).toBeNull()
    expect(suggestUseSection('مرطب عناية المرأة')).not.toBe('womens-care')
  })
})

describe('reading the pharmacy system export for review', () => {
  it('reads stretched Arabic column titles and suggests a section', () => {
    const row = mapExcelRow({
      'الكـود': '0101508',
      'اســم الصـــنف': 'فيتامين ا+هـ كبسول /الفتح',
      'الرصيــــد': 17.5,
      'القيمــــــة': 23887.5,
    })
    expect(row?.store_code).toBe('0101508')
    expect(row?.qty).toBe(17.5)
    expect(row?.category_slug).toBe('vitamins')
    // The stock value column is not a selling price.
    expect(row?.price).toBeNull()
  })

  it('keeps a section written in the file and ignores an unknown one', () => {
    expect(mapExcelRow({ name_ar: 'شراب للسعال', code: 'A', category_slug: 'hygiene' })?.category_slug).toBe('hygiene')
    expect(mapExcelRow({ name_ar: 'ازميكس', code: 'B', category_slug: 'womens-care' })?.category_slug).toBeNull()
  })
})
