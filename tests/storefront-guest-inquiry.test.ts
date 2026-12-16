import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  buildGuestInquiryText,
  guestInquiryUrl,
  MAX_INQUIRY_NAMES,
  VERIFIED_BRANCH_INBOXES,
} from '../src/lib/guest-inquiry'
import { publicCatalogSearchTerms } from '../src/lib/public-catalog-search'
import { PHARMACY } from '../src/shared/branding'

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
  it('the store links to women’s care and falls back to asking about availability', () => {
    expect(shop).toContain('to="/women-care"')
    expect(shop).toContain('اسأل عن التوفر')
    expect(shop).not.toMatch(/متوفر الآن|in stock/i)
  })
  it('lets a guest ask about one product from the store without the cart, price or checkout', () => {
    expect(shop).toContain('guestInquiryUrl([product.name_ar])')
    expect(shop).toContain('product.requires_prescription === false && (')
    expect(shop).not.toMatch(/\/checkout|sbdma|unit_price|selling_price/)
  })
  it('asks about price and availability on store cards, which show no numeric price', () => {
    const card = shop.slice(shop.indexOf('function ProductCard('), shop.indexOf('function Pagination('))
    expect(card).toContain('اسألي عن السعر والتوفر على واتساب')
    expect(card).toContain("aria-label={'اسألي عن السعر والتوفر: ' + product.name_ar + ' على واتساب'}")
    expect(card).not.toContain('اسألي عن التوفر على واتساب')
    // No price field, official reference price or cost is read on the card, and the draft stays names-only.
    expect(card).not.toMatch(/price|cost|insurance|ر\.ي|YER|toLocaleString|\$\{?product\.(?!id|name_ar|name_en|brand|strength|requires_prescription)/i)
    expect(buildGuestInquiryText(['بانادول'])).toBe('مرحبًا، أستفسر عن توفر الأصناف التالية:\n- بانادول')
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
