import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const query = vi.hoisted(() => ({ state: {} as Record<string, unknown>, options: vi.fn() }))
vi.mock('@tanstack/react-query', () => ({
  useQuery: (options: unknown) => { query.options(options); return query.state },
}))
vi.mock('@tanstack/react-start', () => ({ useServerFn: () => vi.fn() }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: unknown }) => children,
}))
vi.mock('@/lib/ai/gemini-product-descriptions.functions', () => ({ getProductAiGuide: vi.fn() }))

import { ProductAiGuide } from '@/components/store/ProductAiGuide'

const reviewed = {
  summary: 'synthetic reviewed summary',
  activeIngredient: 'synthetic ingredient',
  indications: ['synthetic indication'],
  interactions: ['synthetic interaction'],
  dosage: [], precautions: [], ingredients: [],
  reviewedOn: '2026-12-10',
  sourceUrl: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=fixture',
}
const render = (canMatch: boolean, productId = 'synthetic-fixture') =>
  renderToStaticMarkup(createElement(ProductAiGuide, { productId, canMatch, showReviewNotice: true }))

describe('medicine guide customer-visible states', () => {
  beforeEach(() => {
    query.options.mockClear()
    query.state = { data: undefined, isLoading: false, isError: false, isFetching: false, refetch: vi.fn() }
  })
  it('keeps incomplete identity visible without cached guidance or topic buttons', () => {
    query.state.data = reviewed
    const html = render(false)
    expect(html).toContain('دليل الدواء لهذا الصنف')
    expect(html).toContain('بيانات العبوة غير مكتملة')
    expect(html).not.toContain(reviewed.summary)
    expect(html).not.toContain('aria-pressed')
    expect(query.options).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }))
  })
  it('prioritizes the specific regulator notice over cached clinical information', () => {
    query.state.data = reviewed
    const html = render(true, '169389d9-766f-4ad0-874e-f0f72763fb33')
    expect(html).toContain('العبوة تحتاج تحققًا من الصيدلي')
    expect(html).not.toContain(reviewed.summary)
    expect(html).not.toContain('aria-pressed')
    expect(query.options).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }))
  })
  it('shows the retry action without suggesting the medicine is safe', () => {
    query.state.isError = true
    expect(render(true)).toContain('إعادة المحاولة')
    expect(render(true)).toContain('لا يعني ذلك عدم وجود نشرة أو تداخلات')
  })
  it('shows the reviewed source and topic controls only for a matching available guide', () => {
    query.state.data = reviewed
    const html = render(true)
    expect(html).toContain(reviewed.summary)
    expect(html).toContain(reviewed.sourceUrl)
    expect(html).toContain('aria-pressed')
  })
})
