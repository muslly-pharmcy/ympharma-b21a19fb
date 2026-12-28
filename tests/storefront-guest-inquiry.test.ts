import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProductImage } from '../src/components/store/ProductImage'
import { ProductInquiryLink } from '../src/components/store/ProductInquiryLink'
import { approvedProductImage } from '../src/lib/store/product-images'
import {
  buildGuestInquiryText,
  guestInquiryUrl,
  MAX_INQUIRY_NAMES,
  VERIFIED_BRANCH_INBOXES,
} from '../src/lib/guest-inquiry'
import { arrangeShopSections, canManageShopSections, normalizeSectionOrder } from '../src/lib/shop-sections'
import { publicCatalogSearchTerms } from '../src/lib/public-catalog-search'
import { PHARMACY } from '../src/shared/branding'
import {
  productReviewRequired, PRODUCT_REVIEW_NOTICE, PRODUCT_REVIEW_PRIVACY, PRODUCT_REVIEW_CART,
} from '../src/lib/product-review-copy'

const read = (path: string) => readFileSync(path, 'utf8')

describe('guest WhatsApp inquiry draft', () => {
  it('contains product names only, on separate lines', () => {
    const text = buildGuestInquiryText(['كريم مرطب', 'Sunscreen SPF 50'])
    expect(text).toBe('مرحبًا، أستفسر عن توفر الأصناف التالية:\n- كريم مرطب\n- Sunscreen SPF 50')
  })
  it('strips line breaks and symbols so a name cannot inject extra content', () => {
    const text = buildGuestInquiryText(['شامبو\nالعنوان: كريتر\r\n@#$', null, 42, '   '])
    expect(text.split('\n')).toHaveLength(2)
    expect(text.split('\n')[1]).toBe('- شامبو العنوان كريتر')
  })
  it('caps the list and deduplicates names', () => {
    const many = Array.from({ length: 40 }, (_, i) => 'صنف ' + i)
    expect(buildGuestInquiryText([...many, 'صنف 0']).split('\n')).toHaveLength(MAX_INQUIRY_NAMES + 1)
  })
  it('never guesses a branch while no branch inbox is verified', () => {
    expect(VERIFIED_BRANCH_INBOXES).toHaveLength(0)
    expect(buildGuestInquiryText(['كريم'], 'كريتر')).not.toContain('كريتر')
  })
  it('targets the published pharmacy WhatsApp number', () => {
    expect(guestInquiryUrl(['كريم']).startsWith(PHARMACY.whatsappUrl + '?text=')).toBe(true)
  })
})

describe('guest path surfaces', () => {
  const cart = read('src/components/store/GuestQuoteCart.tsx')
  const women = read('src/routes/women-care.tsx')
  const shop = read('src/routes/shop.tsx')
  it('guest cart sends names only and never routes guests to checkout', () => {
    expect(cart).toContain('guestInquiryUrl')
    expect(cart).not.toContain('/checkout')
    expect(cart).not.toMatch(/price|sbdma|phone|address|quantity\)/i)
  })
  it('women’s care is bilingual, price-free and makes no weight-loss guarantee or drug suggestion', () => {
    expect(women).toContain("dir={lang === 'ar' ? 'rtl' : 'ltr'}")
    for (const heading of ['البشرة والشعر', 'العناية الشخصية', 'إدارة الوزن', 'Skin and hair', 'Personal care', 'Healthy weight'])
      expect(women).toContain(heading)
    expect(women).toContain('مراجعة صيدلي')
    expect(women).not.toMatch(/ر\.ي|ريال|YER|\$\d|مضمون|guaranteed|\/checkout|\/product\//i)
  })
  it('the store links to women’s care and never claims availability', () => {
    expect(shop).toContain('to="/women-care"')
    expect(shop).not.toMatch(/متوفر الآن|in stock/i)
  })
  it('lets a guest ask about one product from the store without the cart, price or checkout', () => {
    expect(shop).toContain('<ProductInquiryLink')
    expect(shop).toContain('const reviewOnly = productReviewRequired(product.requires_prescription)')
    expect(shop).toContain('reviewOnly && (')
    expect(shop).not.toMatch(/\/checkout|sbdma|unit_price|selling_price/)
  })
  it('asks about price and availability on store cards, which show no numeric price', () => {
    const card = shop.slice(shop.indexOf('function ProductCard('), shop.indexOf('function Pagination('))
    const inquiry = read('src/components/store/ProductInquiryLink.tsx')
    const label = 'اسأل عن السعر والتوفر عبر واتساب'
    // One shared component: primary wording and accessible name each appear once.
    expect(inquiry.split(label).length - 1).toBe(1)
    expect(inquiry).toContain("aria-label={'اسأل عن السعر والتوفر: ' + productName + ' عبر واتساب، ' + GUEST_INQUIRY_CONTACTS.primary.labelAr}")
    expect(card.match(/<ProductInquiryLink\b/g)?.length).toBe(1)
    expect(card).not.toMatch(/اسألي|اسأل عن السعر\n|اسأل عن التوفر\n/)
    expect(card.match(/<a\b/g) ?? []).toHaveLength(0)
    expect(card).toContain('approvedOnly')
    // No price field, official reference price or cost is read on the card, and the draft stays names-only.
    expect(card).not.toMatch(/price|cost|insurance|ر\.ي|YER|toLocaleString|\$\{?product\.(?!id|name_ar|name_en|brand|strength|requires_prescription)/i)
    expect(buildGuestInquiryText(['بانادول'])).toBe('مرحبًا، أستفسر عن توفر الأصناف التالية:\n- بانادول')
  })
})

describe('products requiring pharmacist review remain inquiry-only, not inquiry-blocked', () => {
  it('opens a names-only WhatsApp draft to the published pharmacy contact', () => {
    const html = renderToStaticMarkup(
      createElement(ProductInquiryLink, { productName: 'دواء يحتاج وصفة' }),
    )
    expect(html).toContain('اسأل عن السعر والتوفر عبر واتساب')
    expect(html).toContain(encodeURIComponent('دواء يحتاج وصفة'))
    expect(html).not.toContain('target="_blank"')
    expect(html).toContain('href="/contact#contact-options"')
    expect(html).toContain(PHARMACY.whatsappUrl + '?text=')
    expect(html).not.toMatch(/\/auth|\/checkout|address|phone|patient/i)
  })

  it('offers inquiry on store, home/search cards and product detail while preserving review restrictions and privacy', () => {
    const shop = read('src/routes/shop.tsx').slice(
      read('src/routes/shop.tsx').indexOf('function ProductCard('),
      read('src/routes/shop.tsx').indexOf('function Pagination('),
    )
    const shared = read('src/components/store/ProductCard.tsx')
    const detail = read('src/routes/product.$productId.tsx')
    expect(shop).toContain('<ProductInquiryLink')
    expect(shop).toContain('productReviewRequired(product.requires_prescription)')
    expect(shop).toContain('{PRODUCT_REVIEW_NOTICE}')
    expect(shop).toContain('{PRODUCT_REVIEW_PRIVACY}')
    expect(shop).not.toContain('reviewOnly ? (')
    expect(shared).toContain('<ProductInquiryLink')
    // Prescription inquiries must remain available regardless of login status.
    expect(shared).toContain('const reviewOnly = productReviewRequired(product.requires_prescription)')
    expect(shared).toContain('{reviewOnly ? (')
    expect(shared).not.toContain('reviewOnly && !isAuthenticated')
    const inquiryBranch = shared.slice(shared.indexOf('{reviewOnly ? ('), shared.indexOf(') : (', shared.indexOf('{reviewOnly ? (')))
    expect(inquiryBranch).toContain('<ProductInquiryLink productName={name} />')
    expect(inquiryBranch).toContain('{PRODUCT_REVIEW_NOTICE}')
    expect(inquiryBranch).toContain('{PRODUCT_REVIEW_PRIVACY}')
    expect(inquiryBranch).not.toMatch(/addGuestLine|addToCart|mutation\.mutate/)
    expect(shared).toContain('disabled={authLoading || mutation.isPending || reviewOnly}')
    expect(detail).toContain('<ProductInquiryLink')
    expect(detail).toContain('productReviewRequired(product.requires_prescription) ? (')
    const reviewBranch = detail.slice(detail.indexOf('{productReviewRequired(product.requires_prescription) ? ('), detail.indexOf(') :', detail.indexOf('{productReviewRequired(product.requires_prescription) ? (')))
    expect(reviewBranch).toContain('{PRODUCT_REVIEW_NOTICE}')
    expect(reviewBranch).toContain('{PRODUCT_REVIEW_CART}')
    expect(reviewBranch).toContain('{PRODUCT_REVIEW_PRIVACY}')
    expect(reviewBranch).not.toMatch(/addGuestLine|addToCart|mutation\.mutate|upload|رفع\s*الوصفة/)
    for (const source of [shop, shared, detail]) {
      expect(source).not.toMatch(/يحتاج وصفة طبية|يتطلب مراجعة وصفة طبية|يتطلب <b>وصفة طبية/)
    }
    expect(PRODUCT_REVIEW_NOTICE).toContain('مراجعة الصيدلي')
    expect(PRODUCT_REVIEW_PRIVACY).toContain('الاستفسار لا يُنشئ طلبًا')
    expect(PRODUCT_REVIEW_PRIVACY).toContain('لا ترسل وصفات أو بيانات صحية')
    expect(PRODUCT_REVIEW_CART).toContain('لا يمكن إضافته إلى السلة مباشرة')
    expect(productReviewRequired(false)).toBe(false)
    for (const value of [true, null, undefined, 'false']) expect(productReviewRequired(value)).toBe(true)
  })
})

describe('store sections', () => {
  const cat = (slug: string) => ({ slug })
  it('shows the owner’s eight sections in order and keeps women’s care separate', () => {
    const shuffled = ['general', 'pain-fever', 'womens-care', 'vitamins', 'first-aid', 'cold-flu', 'mother-baby', 'digestive', 'skin-care', 'hygiene'].map(cat)
    const { ordered, womenCare } = arrangeShopSections(shuffled)
    expect(ordered.map((c) => c.slug)).toEqual(['cold-flu', 'digestive', 'first-aid', 'skin-care', 'vitamins', 'hygiene', 'mother-baby', 'pain-fever'])
    expect(womenCare?.slug).toBe('womens-care')
  })
  it('uses the order saved from the admin panel, and the owner’s order when none is saved', () => {
    const saved = [
      { slug: 'cold-flu', sort_order: 3 }, { slug: 'vitamins', sort_order: 1 },
      { slug: 'digestive', sort_order: 2 }, { slug: 'womens-care', sort_order: 1 },
    ]
    const { ordered, womenCare } = arrangeShopSections(saved)
    expect(ordered.map((c) => c.slug)).toEqual(['vitamins', 'digestive', 'cold-flu'])
    expect(womenCare?.slug).toBe('womens-care')
    const unsaved = saved.map((c) => ({ ...c, sort_order: 0 }))
    expect(arrangeShopSections(unsaved).ordered.map((c) => c.slug)).toEqual(['cold-flu', 'digestive', 'vitamins'])
  })
  it('lets only platform admins save an order, and never one with women’s care or repeats', () => {
    expect(canManageShopSections({ roles: ['user'] })).toBe(false)
    expect(canManageShopSections({ roles: [] })).toBe(false)
    expect(canManageShopSections({ roles: ['admin'] })).toBe(true)
    expect(normalizeSectionOrder(['vitamins', 'cold-flu'])).toEqual(['vitamins', 'cold-flu'])
    expect(() => normalizeSectionOrder(['womens-care'])).toThrow()
    expect(() => normalizeSectionOrder(['vitamins', 'vitamins'])).toThrow()
    expect(() => normalizeSectionOrder([])).toThrow()
    const server = read('src/lib/shop-sections.server.ts')
    expect(server.indexOf('canManageShopSections(actor)')).toBeLessThan(server.indexOf('supabaseAdmin'))
  })
  it('puts the «كل الأقسام» filter first', () => {
    const shop = read('src/routes/shop.tsx')
    const nav = shop.slice(shop.indexOf('aria-label="أقسام المتجر"'))
    expect(nav.indexOf('كل الأقسام')).toBeGreaterThan(-1)
    expect(nav.indexOf('كل الأقسام')).toBeLessThan(nav.indexOf('sections.ordered.map'))
  })
  it('never substitutes a stock photo when a product has no approved image', () => {
    const image = read('src/components/store/ProductImage.tsx')
    expect(image).toContain('if (approvedOnly && (!approved || failed))')
    expect(image.indexOf('if (approvedOnly')).toBeLessThan(image.indexOf('<img'))
  })
})

describe('approved-only product photos across the public storefront', () => {
  const stock = 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400'
  const approved = 'https://media.example.test/catalog-media/prod-1/primary.webp?token=synthetic'
  const html = (product: Record<string, string | null>) =>
    renderToStaticMarkup(createElement(ProductImage, { product, alt: 'صنف تجريبي', approvedOnly: true }))

  it('shows the product’s own approved photo', () => {
    expect(approvedProductImage({ id: 'prod-1', primary_image_url: approved })).toBe(approved)
    const out = html({ id: 'prod-1', primary_image_url: approved })
    expect(out).toContain('<img')
    expect(out).toContain('media.example.test/catalog-media/prod-1/primary.webp')
    expect(out).not.toContain('neutral-product-image')
  })
  it('rejects a legacy stock photo, a category pool photo and a non-https value', () => {
    for (const product of [
      { id: 'prod-2', name_ar: 'بانادول أقراص', image_url: stock },
      { id: 'prod-3', name_ar: 'شراب للسعال', primary_image_url: null },
      { id: 'prod-4', primary_image_url: 'http://media.example.test/a.webp' },
      { id: 'prod-5', primary_image_url: 'javascript:alert(1)', image_url: stock },
    ]) {
      expect(approvedProductImage(product)).toBeNull()
      const out = html(product)
      expect(out).toContain('data-testid="neutral-product-image"')
      // Only the section illustration may appear, labelled as not the product.
      expect(out).not.toMatch(/unsplash|media\.example\.test|javascript:/)
      expect(out).toContain('صورة توضيحية للقسم، ليست صورة المنتج')
    }
  })
  it('uses the approved-only image on store, search, home cards and the product page', () => {
    for (const path of ['src/routes/shop.tsx', 'src/routes/search.tsx', 'src/components/store/ProductCard.tsx', 'src/routes/product.$productId.tsx']) {
      const source = read(path)
      const uses = source.match(/<ProductImage\b[^>]*>/g) ?? []
      expect(uses.length, path).toBeGreaterThan(0)
      for (const use of uses) expect(use, path).toContain('approvedOnly')
    }
    const detail = read('src/routes/product.$productId.tsx')
    expect(detail).not.toMatch(/og:image|twitter:image|\.image_url/)
  })
})

describe('Arabic/English catalog search variants', () => {
  it('matches word-final taa marbuta and haa interchangeably', () => {
    expect(publicCatalogSearchTerms('مرطبه')).toContain('مرطبة')
    expect(publicCatalogSearchTerms('غسول بشرة')).toContain('غسول بشره')
  })
  it('leaves English queries and strengths untouched', () => {
    expect(publicCatalogSearchTerms('Sunscreen 50')).toEqual(['Sunscreen 50'])
  })
})
