import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

describe('public storefront contract (static regression checks)', () => {
  // Rendered guide state coverage now lives in product-ai-guide-render.test.ts.
  it('keeps prescription inquiry available for signed-in and guest customers', () => {
    const card = read('src/components/store/ProductCard.tsx')
    expect(card).toContain('{reviewOnly ? (')
    expect(card).toContain('<ProductInquiryLink productName={name} />')
  })
  it('provides a clear search action and mobile catalog grid', () => {
    const shop = read('src/routes/shop.tsx')
    expect(shop).toContain('aria-label="مسح البحث"')
    expect(shop).toContain('grid-cols-2 gap-3')
    expect(shop).toContain('min-w-0')
  })
})
