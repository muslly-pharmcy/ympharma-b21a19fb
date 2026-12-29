import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { productReviewRequired, PRODUCT_REVIEW_NOTICE, PRODUCT_REVIEW_PRIVACY, PRODUCT_REVIEW_CART } from '../src/lib/product-review-copy'

describe('guest catalog review copy does not claim clinical classification', () => {
  const cases = [
    { name: 'Dove', requires_prescription: null },
    { name: 'Sunsilk', requires_prescription: true },
    { name: 'minoxidil', requires_prescription: true },
    { name: 'Dove', requires_prescription: false },
    { name: 'Sunsilk', requires_prescription: undefined },
  ]
  it.each(cases)('keeps restriction independently of name: $name $requires_prescription', ({ requires_prescription }) => {
    expect(productReviewRequired(requires_prescription)).toBe(requires_prescription !== false)
  })
  it('only explicit false permits existing flow, even malformed inputs', () => {
    for (const v of ['false', 0, '', {}, NaN, true, null, undefined]) expect(productReviewRequired(v)).toBe(true)
  })
  it('asks pharmacist without claiming a prescription class or requesting upload', () => {
    expect(PRODUCT_REVIEW_NOTICE).toContain('مراجعة الصيدلي')
    expect(PRODUCT_REVIEW_NOTICE).not.toMatch(/يتطلب وصفة|يحتاج وصفة|وصفة طبية/)
    expect(PRODUCT_REVIEW_PRIVACY).toContain('الاستفسار لا يُنشئ طلبًا')
    expect(PRODUCT_REVIEW_PRIVACY).toContain('لا ترسل وصفات أو بيانات صحية')
    expect(PRODUCT_REVIEW_CART).toContain('لا يمكن إضافته')
  })
  const sources = [
    'src/routes/product.$productId.tsx',
    'src/routes/shop.tsx',
    'src/components/store/ProductCard.tsx',
  ]
  it.each(sources)('integrates neutral notice and privacy in actual source: %s', path => {
    const source = readFileSync(new URL('../'+path, import.meta.url), 'utf8')
    expect(source).toContain('productReviewRequired(product.requires_prescription)')
    expect(source).toContain('{PRODUCT_REVIEW_NOTICE}')
    expect(source).toContain('{PRODUCT_REVIEW_PRIVACY}')
    expect(source).toContain('<ProductInquiryLink')
    expect(source).not.toMatch(/يتطلب <b>وصفة طبية|يحتاج وصفة طبية|رفع\s*الوصفة|يتطلب مراجعة وصفة طبية/)
  })
  it('preserves restricted detail and home cart branch, shop stays inquiry-only', () => {
    const detail = readFileSync(new URL('../src/routes/product.$productId.tsx', import.meta.url), 'utf8')
    const home = readFileSync(new URL('../src/components/store/ProductCard.tsx', import.meta.url), 'utf8')
    const shop = readFileSync(new URL('../src/routes/shop.tsx', import.meta.url), 'utf8')
    expect(detail).toMatch(/productReviewRequired\(product\.requires_prescription\) \? \([\s\S]*?PRODUCT_REVIEW_PRIVACY[\s\S]*?\) : !isAuthenticated \? \([\s\S]*?addGuestLine\(product\)/)
    expect(home).toMatch(/reviewOnly \? \([\s\S]*?PRODUCT_REVIEW_PRIVACY[\s\S]*?\) : \([\s\S]*?disabled=\{authLoading \|\| mutation\.isPending \|\| reviewOnly\}/)
    expect(shop).not.toContain('addGuestLine(')
  })
  it('guide fallback does not label unknown product a medicine or solicit sensitive data', () => {
    const guide = readFileSync(new URL('../src/components/store/ProductAiGuide.tsx', import.meta.url), 'utf8')
    expect(guide).not.toContain('هذا الدواء')
    expect(guide).toContain('عبر قناة خاصة')
    expect(guide).toContain('لا ترسل بيانات صحية عبر رابط الاستفسار')
  })
})
