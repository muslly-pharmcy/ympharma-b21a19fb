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
    expect(route).toContain('product.active_ingredients.length > 0')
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
})
