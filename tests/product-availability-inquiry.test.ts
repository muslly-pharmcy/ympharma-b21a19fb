import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PharmacologyPanel } from '../src/components/store/PharmacologyPanel'
import type { PharmacologyResolvable } from '../src/lib/medical/pharmacology-tree'

const render = (product: PharmacologyResolvable) =>
  renderToStaticMarkup(createElement(PharmacologyPanel, { product, displayName: 'صنف تجريبي' }))

describe('product availability inquiry', () => {
  it.each([
    { name_ar: 'شامبو أطفال بيجون، ٢٠٠ مل' },
    { name_ar: 'غسول يدين', generic_name: 'hyaluronic acid' },
    { name_ar: 'فيتامين تجريبي', active_ingredients: 'vitamin C' },
    { name_en: 'Brand label with paracetamol but no ingredient record' },
  ])('keeps ordinary or unidentified products on the neutral inquiry path', (product) => {
    const html = render(product)
    expect(html).toContain('يرجى تأكيد توفر الصنف قبل الطلب')
    expect(html).toContain('طلب توفير خاص')
    expect(html).not.toContain('اقترح بديلاً دوائياً')
    expect(html).not.toContain('المرجع الدوائي الأكاديمي')
  })

  it('keeps pharmacist handoff for a recognized medicinal ingredient', () => {
    const html = render({ active_ingredients: 'paracetamol' })
    expect(html).toContain('طلب توفير خاص')
    expect(html).toContain('اقترح بديلاً دوائياً')
  })
})
