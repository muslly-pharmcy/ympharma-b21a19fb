import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8')
describe('public care and Aden delivery claims', () => {
  it('offers safe guest routes without offering public upload, tracking or a clinical promise', () => {
    const component = read('../src/components/store/LocalCareStart.tsx')
    expect(read('../src/routes/shop.tsx')).toContain('<LocalCareStart />')
    expect(component).toContain('to="/contact"')
    expect(component).toContain('to="/delivery/aden"')
    expect(component).not.toMatch(/wa\.me|type="file"|navigator\.geolocation/)
    expect(read('../src/routes/search.tsx')).not.toContain("to: '/vision-lab'")
  })
  it('separates confirmed pharmacy opening hours from unverified delivery availability and cold chain', () => {
    const delivery = read('../src/routes/delivery.aden.tsx')
    expect(delivery).toContain('يُراجع التوصيل لكل طلب')
    expect(delivery).toContain('قبل تأكيد التوصيل')
    expect(delivery).not.toMatch(/30–60|30 – 60|2 فجراً|صوّر الوصفة|منصة توصيل عدن/)
    expect(delivery).toContain('ولا تعني ساعات الفرع أن خدمة التوصيل متاحة في الوقت نفسه')
    const entityStart = delivery.indexOf("'@type': 'Pharmacy'")
    const offerStart = delivery.indexOf('makesOffer:', entityStart)
    const facility = delivery.slice(entityStart, offerStart)
    expect(entityStart).toBeGreaterThanOrEqual(0)
    expect(offerStart).toBeGreaterThan(entityStart)
    expect(facility).toContain('openingHoursSpecification: PHARMACY.openingHoursSpecification')
    expect(delivery.match(/openingHoursSpecification\s*:/g)).toHaveLength(1)
    expect(delivery.slice(offerStart)).not.toMatch(/openingHoursSpecification|توصيل[^.\n]{0,30}(?:24 ساعة|على مدار الساعة|24\/7)|(?:24 ساعة|على مدار الساعة|24\/7)[^.\n]{0,30}توصيل/)
  })
})
