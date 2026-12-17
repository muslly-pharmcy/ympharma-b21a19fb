import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ProductInquiryLink } from '../src/components/store/ProductInquiryLink'

describe('homepage bundles are inquiry-only', () => {
  it('does not read a seeded legacy price or submit an order from a public card', () => {
    const card = readFileSync('src/components/store/HealthBundles.tsx', 'utf8')
    expect(card).toContain('<ProductInquiryLink productName={b.title_ar} />')
    expect(card).not.toMatch(/bundle_price|discount_label|orderHealthBundle|أسعار مخفّضة/)
    const seed = { title_ar: 'باقة اختبار', bundle_price: 18500, discount_label: 'خصم ٢٠٪' }
    const html = renderToStaticMarkup(createElement(ProductInquiryLink, { productName: seed.title_ar }))
    expect(html).toContain(encodeURIComponent(seed.title_ar))
    expect(html).toContain('/contact#contact-options')
    expect(html).not.toMatch(/18500|18,500|١٨٬٥٠٠|خصم|checkout/)
  })

  it('returns only the allowed bundle columns without spreading raw rows', () => {
    const source = readFileSync('src/lib/store-requests.functions.ts', 'utf8')
    const list = source.slice(source.indexOf('export const listHealthBundles'), source.indexOf('const bundleOrderSchema'))
    expect(list).toContain(".select('id, slug, title_ar, description_ar')")
    expect(list).not.toMatch(/bundle_price|discount_label|\.\.\.b\b/)
  })
})
