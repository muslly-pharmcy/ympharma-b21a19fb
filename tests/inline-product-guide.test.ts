import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8')
describe('inline source-bound product guide', () => {
  it('places the guide before commercial actions, not below them', () => {
    const route = read('../src/routes/product.$productId.tsx')
    const guideAt = route.indexOf('<ProductAiGuide')
    const priceAt = route.indexOf('اسأل عن السعر والتوفر', guideAt)
    expect(guideAt).toBeGreaterThan(0)
    expect(priceAt).toBeGreaterThan(guideAt)
    expect(route.match(/<ProductAiGuide/g)).toHaveLength(1)
    expect(route).toContain('canMatch={presentation.canMatch}')
    expect(read('../src/lib/public-product-presentation.ts')).toContain('ingredients.every(nonempty)')
  })

  it('offers topics while continuing to block unsourced medical content', () => {
    const panel = read('../src/components/store/ProductAiGuide.tsx')
    expect(panel).toContain('aria-pressed')
    expect(panel).toContain('التداخلات الدوائية')
    expect(panel).toContain('الجرعة وطريقة الاستعمال')
    expect(panel).toContain('لا نعرض جرعات أو تداخلات غير موثقة')
    expect(panel).toContain('عدم عرض تداخلات هنا لا يعني عدم وجودها')
    expect(panel).not.toMatch(/useAI\(|sendMessage\(|textarea/)
  })
  it('does not display empty topic buttons or fetch clinical content for a safety-review candidate', () => {
    const panel = read('../src/components/store/ProductAiGuide.tsx')
    const server = read('../src/lib/ai/gemini-product-descriptions.functions.ts')
    expect(panel).toContain('data && canMatch && !safetyReview &&')
    expect(panel).toContain('enabled: canMatch && !safetyReview')
    expect(server).toContain('if (guideSafetyReview(productId)) return null')
  })
  it('adds the same no-prefetch guide link to the home, shop and search cards', () => {
    for (const file of ['../src/components/store/ProductCard.tsx', '../src/routes/shop.tsx', '../src/routes/search.tsx']) {
      expect(read(file)).toContain('<ProductGuideLink ')
    }
    const link = read('../src/components/store/ProductGuideLink.tsx')
    expect(link).toContain('params={{ productId }}')
    expect(link).toContain('hash={PRODUCT_GUIDE_ANCHOR}')
    expect(link).not.toMatch(/getProductAiGuide|useQuery|fetch\(/)
    const guide = read('../src/components/store/ProductAiGuide.tsx')
    expect(guide).toContain('id={PRODUCT_GUIDE_ANCHOR}')
    expect(guide).toContain('data.activeIngredient')
  })
})

