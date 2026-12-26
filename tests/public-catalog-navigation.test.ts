import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(path, 'utf8')
const search = read('src/routes/search.tsx')

describe('public catalogue navigation wiring', () => {
  it('keeps page in the query key and the catalogue request, then resets it for a new term', () => {
    expect(search).toContain("['search-products', query, page]")
    expect(search).toContain('search: query, page, pageSize: PAGE_SIZE')
    expect(search).toContain('q: submitted || undefined, page: undefined')
    expect(search).toContain('q: query, page: page + 1')
    expect(search).toContain('q: query, page: page - 1')
    expect(search).toContain('العودة إلى أول صفحة')
  })

  it('labels the search control and reports the result total, not the page size', () => {
    expect(search).toContain('aria-label="ابحث في منتجات وخدمات صيدلية المصلي"')
    expect(search).toContain('const total = data?.total ?? 0')
    expect(search).not.toContain('${products.length}')
  })

  it('breaks timestamp ties consistently before slicing pages', () => {
    expect(read('src/lib/catalog.functions.ts')).toContain('fetchPublicCatalogPage(supabase, data, PUBLIC_PRODUCT_COLUMNS)')
    const catalog = read('src/lib/public-catalog-list.server.ts')
    expect(catalog).toMatch(/\.order\('updated_at', \{ ascending: false \}\)\s+\.order\('id', \{ ascending: true \}\)\s+\.range\(from, to\)/)
  })

  it('preserves form and strength but keeps unreviewed catalogue copy out of the guide entry', () => {
    const card = read('src/components/store/ProductCard.tsx')
    expect(card).toContain('const form = p.dosage_form')
    expect(card).toContain('const strength = p.strength')
    expect(card).not.toContain('p.description_ar')
    expect(card).not.toContain('product.generic_name')
    expect(card).toContain('<ProductGuideLink productId={product.id} name={name} medicalCandidate={presentation.medicalCandidate} />')
    expect(card).toContain('اسأل الصيدلية عن تفاصيل الصنف')
    expect(card).not.toContain('استشر الصيدلي لمعرفة الجرعة المناسبة')
  })
})

