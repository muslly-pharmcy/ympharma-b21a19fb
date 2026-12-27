import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

describe('public storefront contract (static regression checks)', () => {
  it('keeps the information anchor visible and preserves reviewed-guide and safety branches', () => {
    const guide = read('src/components/store/ProductAiGuide.tsx')
    expect(guide).not.toMatch(/if\s*\([^\n]*!showReviewNotice[^\n]*\)\s*return null/)
    expect(guide).toContain('safetyReview ? (')
    expect(guide).toContain(': !canMatch ? (')
    expect(guide).toContain(': isError ? (')
    expect(guide).toContain('refetch()')
    expect(guide).toContain('aria-pressed')
    expect(guide).toContain('data.sourceUrl')
  })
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

