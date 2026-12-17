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
  it('drops unverified hours and guaranteed cold chain from public delivery copy and metadata', () => {
    const delivery = read('../src/routes/delivery.aden.tsx')
    expect(delivery).toContain('يُراجع التوصيل لكل طلب')
    expect(delivery).toContain('قبل تأكيد التوصيل')
    expect(delivery).not.toMatch(/30–60|30 – 60|2 فجراً|صوّر الوصفة|منصة توصيل عدن|openingHoursSpecification/)
  })
})
