import { createElement, type ComponentType, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
const fx = vi.hoisted(() => {
  const deny = vi.fn(async () => { throw Error('SYNTHETIC_NETWORK_DENIED') })
  vi.stubGlobal('fetch', deny)
  return { deny, product: vi.fn(), images: vi.fn(), add: vi.fn(), guest: vi.fn(), guide: vi.fn(), loaderData: undefined as unknown }
})
vi.mock('@tanstack/react-router', async importOriginal => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>()
  return {
    ...actual, createFileRoute: () => (options: Record<string, unknown>) => ({
      ...options, useLoaderData: () => fx.loaderData,
      useParams: () => ({ productId: '11111111-1111-4111-8111-111111111111' }),
    }),
    Link: ({ children }: { children: ReactNode }) => createElement('span', null, children),
    useNavigate: () => vi.fn(),
  }
})
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }))
vi.mock('@/lib/catalog.functions', () => ({ getProduct: fx.product }))
vi.mock('@/lib/storefront.functions', () => ({ listProductImageUrls: fx.images }))
vi.mock('@/lib/public-query-cache', () => ({ PRODUCT_IMAGE_REFRESH_MS: 10_000 }))
vi.mock('@/lib/cart.functions', () => ({ addToCart: fx.add }))
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: false, isLoading: false }) }))
vi.mock('@/lib/guest-cart-store', () => ({ addGuestLine: fx.guest }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/components/store/ProductImage', () => ({ ProductImage: ({ alt }: { alt: string }) => createElement('img', { alt }) }))
vi.mock('@/components/store/ProductInquiryLink', () => ({ ProductInquiryLink: () => createElement('span', null, 'SYNTHETIC_INQUIRY') }))
vi.mock('@/shared/branding', () => ({ PHARMACY: { whatsappUrl: 'https://synthetic.invalid/contact' } }))
vi.mock('@/lib/ai/gemini-product-descriptions.functions', () => ({ getProductAiGuide: fx.guide }))
import { Route } from '../src/routes/product.$productId'
const productId = '11111111-1111-4111-8111-111111111111'
const rawAr = 'SYNTHETIC_UNREVIEWED_AR تعليمات علاجية غير معتمدة'
const rawEn = 'SYNTHETIC_UNREVIEWED_EN unreviewed claim'
const legacyProduct = {
  id: productId, name_ar: 'صنف تجريبي', name_en: 'Synthetic product', brand: 'Synthetic brand',
  strength: 'recorded strength', dosage_form: 'recorded form', manufacturer: 'Synthetic maker',
  active_ingredients: ['recorded identity'], requires_prescription: false, description_ar: rawAr, description_en: rawEn,
}
type RouteFixture = {
  component: ComponentType & { preload?: () => Promise<unknown> }
  head: (context: { params: { productId: string }; loaderData: { product: typeof legacyProduct } }) => unknown
}
const route = Route as unknown as RouteFixture
const Page = route.component
await Page.preload?.()
afterEach(() => {
  expect(fx.deny).not.toHaveBeenCalled()
  for (const fn of [fx.product, fx.images, fx.add, fx.guest, fx.guide]) expect(fn).not.toHaveBeenCalled()
})
afterAll(() => vi.unstubAllGlobals())
describe('public product SSR and metadata ignore unreviewed stale description payload', () => {
  it('actual detail component does not render either raw legacy description; identity and inquiry remain', () => {
    fx.loaderData = { product: legacyProduct, detail: { product: legacyProduct, barcodes: [] } }
    const client = new QueryClient()
    client.setQueryData(['storefront', 'product', productId, 'images'], [])
    client.setQueryData(['storefront', 'product', productId, 'reviewed-medication-guide'], null)
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(Page)))
    expect(html).not.toContain(rawAr); expect(html).not.toContain(rawEn); expect(html).not.toContain('SYNTHETIC_UNREVIEWED')
    for (const text of [legacyProduct.name_ar, legacyProduct.name_en, legacyProduct.brand, legacyProduct.strength, legacyProduct.dosage_form, 'اسأل عن السعر والتوفر', 'طلب توفير خاص', 'لا توجد نشرة مطابقة', 'أضف لقائمة تأكيد السعر والتوفر']) expect(html).toContain(text)
  })
  it('actual product head does not use raw descriptions even with stale input', () => {
    const head = JSON.stringify(route.head({ params: { productId }, loaderData: { product: legacyProduct } }))
    expect(head).not.toContain(rawAr); expect(head).not.toContain(rawEn); expect(head).not.toContain('SYNTHETIC_UNREVIEWED')
    expect(head).toContain(legacyProduct.name_ar); expect(head).toContain(legacyProduct.strength); expect(head).toContain('application/ld+json')
  })
})
