import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
const fx = vi.hoisted(() => {
  const deny = vi.fn(async () => { throw Error('SYNTHETIC_NETWORK_DENIED') })
  vi.stubGlobal('fetch', deny)
  return { deny, guide: vi.fn(async () => { throw Error('Synthetic guide fetch must not run during SSR') }) }
})
vi.mock('@/shared/branding', () => ({ PHARMACY: { whatsappUrl: 'https://synthetic.invalid/contact' } }))
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: React.ReactNode }) => createElement('span', null, children) }))
vi.mock('@/lib/ai/gemini-product-descriptions.functions', () => ({ getProductAiGuide: fx.guide }))
import { PharmacologyPanel } from '../src/components/store/PharmacologyPanel'
import { ProductAiGuide } from '../src/components/store/ProductAiGuide'
import { resolveReviewedGuide, type PublicGuideProduct, type ReviewedGuide } from '../src/lib/ai/product-guide-policy'

// Extra legacy product metadata is intentionally adversarial; it must not
// select a pharmacological class, usage, dosage, timing or recommendation.
const render = (product: Record<string, unknown>, availability?: 'available' | 'unavailable') => {
  const props = { product, displayName: 'صنف تجريبي', availability }
  return renderToStaticMarkup(createElement(PharmacologyPanel, props))
}
const noInferredClaims = (html: string) => {
  for (const label of ['المرجع الدوائي الأكاديمي', 'التصنيف الدوائي', 'آلية العمل', 'الاستخدامات الشائعة', 'تحذيرات ومحاذير', 'اقترح بديلاً دوائياً', '4 غم', '30 دقيقة', 'Beta-lactam', 'NSAID', 'Biguanide']) expect(html).not.toContain(label)
}
afterEach(() => { expect(fx.deny).not.toHaveBeenCalled(); expect(fx.guide).not.toHaveBeenCalled() })
afterAll(() => vi.unstubAllGlobals())
describe('product availability inquiry does not infer clinical information', () => {
  it.each([
    { name_ar: 'شامبو أطفال بيجون، ٢٠٠ مل' },
    { name_ar: 'غسول يدين', generic_name: 'hyaluronic acid' },
    { name_ar: 'فيتامين تجريبي', active_ingredients: 'vitamin C' },
    { name_en: 'Brand label with paracetamol but no ingredient record' },
    { generic_name: 'paracetamol', manufacturer: 'unknown', strength: 'unknown' },
    { active_ingredients: 'amoxicillin', metadata: { ai_guide: { dosage: ['unreviewed'] } } },
    { active_ingredients: 'ciprofloxacin and metformin', dosage_form: 'unknown' },
    { active_ingredients: 'omeprazole', strength: 'unknown', manufacturer: null },
    { active_ingredients: 'non-medical test brand branded-paracetamol-substring' },
    { active_ingredients: ['synthetic unknown', 'paracetamol'], barcode: 'unmatched' },
  ])('keeps unreviewed, ambiguous and high-risk product metadata on neutral pharmacist inquiry: %#', product => {
    const html = render(product)
    expect(html).toContain('يرجى تأكيد توفر الصنف قبل الطلب')
    expect(html).toContain('طلب توفير خاص')
    noInferredClaims(html)
    expect(html).toContain('اسأل الصيدلي عن الخيارات')
    const decoded = decodeURIComponent(html)
    expect(decoded).not.toContain('مضاد حيوي')
    expect(decoded).not.toContain('مسكن مركزي')
    expect(decoded).not.toContain('بديل دوائي مناسب')
  })
  it('retains explicitly confirmed availability and generic inquiry, without equivalence or recommendation', () => {
    expect(render({}, 'unavailable')).toContain('الصنف غير متوفر حالياً')
    expect(render({}, 'available')).toContain('تحتاج كمية خاصة؟')
    noInferredClaims(render({}, 'unavailable'))
  })
})

describe('only exact reviewed guide facts render, independently from inquiry', () => {
  const productId = '11111111-1111-4111-8111-111111111111'
  const product: PublicGuideProduct = { id: productId, is_public: true, status: 'approved', active_ingredients: 'synthetic ingredient a', strength: 'synthetic strength', dosage_form: 'synthetic form', manufacturer: 'synthetic manufacturer', barcode: '0123456789012' }
  const record: ReviewedGuide = { productId, ingredient: 'synthetic ingredient a', strength: 'synthetic strength', form: 'synthetic form', manufacturer: 'synthetic manufacturer', barcode: '0123456789012', reviewedBy: 'synthetic pharmacist', reviewedOn: '2026-12-16', marketEvidence: { market: 'YE', localLeafletMatched: true, evidenceId: 'synthetic local evidence' }, sourceUrl: 'https://dailymed.nlm.nih.gov/dailymed/synthetic-only', summary: 'SYNTHETIC_REVIEWED_SUMMARY', indications: ['SYNTHETIC_REVIEWED_USE'], dosage: [], interactions: [] }
  function guideFor(row: PublicGuideProduct, records: ReviewedGuide[]) {
    const client = new QueryClient()
    client.setQueryData(['storefront', 'product', productId, 'reviewed-medication-guide'], resolveReviewedGuide(row, records))
    return renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(ProductAiGuide, { productId, canMatch: true, showReviewNotice: true })))
  }
  it('renders only synthetic exact reviewed source content via ProductAiGuide, never inquiry panel', () => {
    const html = guideFor(product, [record])
    expect(html).toContain('SYNTHETIC_REVIEWED_SUMMARY')
    expect(html).toContain('SYNTHETIC_REVIEWED_USE')
    expect(html).toContain('synthetic ingredient a')
    expect(html).toContain('https://dailymed.nlm.nih.gov/dailymed/synthetic-only')
    expect(html).toContain('عدم عرض تداخلات هنا لا يعني عدم وجودها')
    expect(render(product as unknown as Record<string, unknown>)).not.toContain('SYNTHETIC_REVIEWED_USE')
  })
  it.each([
    { ...product, manufacturer: 'other' }, { ...product, strength: 'other' },
    { ...product, barcode: null }, { ...product, is_public: false },
  ])('does not display source facts for mismatched or hidden product (%#)', row => {
    const html = guideFor(row, [record])
    expect(html).not.toContain('SYNTHETIC_REVIEWED_SUMMARY')
    expect(html).not.toContain('SYNTHETIC_REVIEWED_USE')
    expect(html).toContain('لا توجد نشرة مطابقة')
  })
  it('does not display reviewed facts when record is missing or ambiguous', () => {
    for (const records of [[], [record, record]]) {
      const html = guideFor(product, records)
      expect(html).not.toContain('SYNTHETIC_REVIEWED_SUMMARY')
      expect(html).toContain('لا توجد نشرة مطابقة')
    }
  })
})
