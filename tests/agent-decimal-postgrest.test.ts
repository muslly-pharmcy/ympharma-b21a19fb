import { describe, expect, it } from 'vitest'
import { decimalPublicProductLookup } from '@/lib/ai/public-product-decimal'

describe.skipIf(process.env.CATALOG_FIXTURE_POSTGREST !== '1')('isolated PostgREST decimal filters', () => {
  it.each(['2.5', '٢.٥', '٢٫٥'])('separates strengths using %s', async (strength) => {
    const query = decimalPublicProductLookup('صنف اختبار ' + strength)!
    const params = new URLSearchParams({
      select: 'id,name_ar,name_en', status: 'eq.approved', is_public: 'eq.true',
      or: '(' + query.filters.join(',') + ')', order: 'id',
    })
    const response = await fetch('http://127.0.0.1:3100/catalog_products?' + params.toString())
    const body = await response.text()
    expect(response.ok, body).toBe(true)
    const rows = JSON.parse(body) as Array<{ id: string; name_ar: string; name_en: string | null }>
    expect(rows.map(({ id }) => id)).toEqual(['a', 'b', 'c', 'larger'])
    expect(rows.filter(({name_ar, name_en}) => query.accepts([name_ar, name_en])).map(({id}) => id)).toEqual(['a', 'b', 'c'])
  })
})
