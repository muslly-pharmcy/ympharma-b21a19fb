import { describe, expect, it } from 'vitest'
import { publicCatalogSearchTerms } from '../src/lib/public-catalog-search'
import { ADEN_DELIVERY_DISTRICTS, ADEN_DELIVERY } from '../src/lib/aden-delivery'
import { PHARMACY_HOURS_LABEL_AR } from '../src/shared/pharmacy-contact'
import { readFileSync } from 'node:fs'

describe('bounded catalog discovery', () => {
  it('supports Arabic orthography and mixed digits without altering strength', () => {
    expect(publicCatalogSearchTerms('إيبُوبـروفين ٤٠٠')).toContain('ايبوبروفين 400')
    expect(publicCatalogSearchTerms('بنادول ١٢٥.٥')).toContain('بنادول 125.5')
    expect(publicCatalogSearchTerms('000١٢٣')).toContain('000123')
  })
  it('does not turn punctuation into a wildcard or alter letters in English', () => {
    expect(publicCatalogSearchTerms('%,()_*')).toEqual([])
    expect(publicCatalogSearchTerms('PanaDol 500')).toEqual(['PanaDol 500'])
    expect(publicCatalogSearchTerms('ا'.repeat(150)).every(t => t.length <= 100)).toBe(true)
  })
})

describe('public delivery facts', () => {
  it('keeps confirmed facility hours separate from unverified delivery cutoff and preserves eight districts', () => {
    expect(ADEN_DELIVERY.facilityHoursLabelAr).toBe(PHARMACY_HOURS_LABEL_AR)
    expect(ADEN_DELIVERY.serviceCutoff).toBeNull()
    expect(ADEN_DELIVERY.requestConfirmationRequired).toBe(true)
    expect(ADEN_DELIVERY).not.toHaveProperty('shopCloses')
    expect(ADEN_DELIVERY_DISTRICTS.map(value => value.name)).toEqual(['كريتر', 'المعلا', 'خورمكسر', 'التواهي', 'الشيخ عثمان', 'المنصورة', 'دار سعد', 'البريقة'])
  })
})


describe('no published product prices and responsible women’s content', () => {
  const read = (path: string) => readFileSync(path, 'utf8')
  it('does not select or render the reference price on public catalog surfaces', () => {
    for (const path of ['src/components/store/ProductCard.tsx', 'src/routes/product.$productId.tsx', 'src/routes/shop.tsx', 'src/lib/catalog.functions.ts']) {
      expect(read(path)).not.toContain('sbdma_official_price')
    }
  })
  it('links a dedicated educational page from the home page without weight-loss product sales links', () => {
    expect(read('src/pages/Storefront.tsx')).toContain('/women-care')
    const page = read('src/routes/women-care.tsx')
    expect(page).toContain('العناية والجمال')
    expect(page).toContain('إدارة الوزن')
    expect(page).toContain('cdc.gov')
    expect(page).not.toContain('/product/')
    expect(page).toContain('PHARMACY.whatsappUrl')
    expect(page).not.toContain('/request')
  })
})
