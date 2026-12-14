import { describe, expect, it } from 'vitest'
import { publicCatalogSearchTerms } from '../src/lib/public-catalog-search'
import { ADEN_DELIVERY_DISTRICTS, ADEN_DELIVERY } from '../src/lib/aden-delivery'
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
  it('distinguishes the cutoff from closing and preserves the published eight districts', () => {
    expect(ADEN_DELIVERY.serviceCutoff).toBe('2:00 فجراً')
    expect(ADEN_DELIVERY.shopCloses).toBe('23:00')
    expect(new Set(ADEN_DELIVERY_DISTRICTS.map(value => value.name)).size).toBe(8)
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
