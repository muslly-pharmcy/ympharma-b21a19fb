// Loaded only by the CI preview process. Never imported by application code.
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
const id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const product = { id, category_id: null, name_ar: 'منتج اختبار اصطناعي', name_en: 'Synthetic product',
  status: 'approved', is_public: true, requires_prescription: false, sbdma_official_price: 125,
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }
const inquiryId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const inquiryProduct = { ...product, id: inquiryId, name_ar: 'صنف استفسار اصطناعي', requires_prescription: true, sbdma_official_price: null }
const server = setupServer(
  http.get('https://ybhrmcdlgyccywpmiucz.supabase.co/rest/v1/:table', ({ params, request }) => {
    if (process.env.E2E_DATA_UNAVAILABLE === 'true') return HttpResponse.json({message:'synthetic outage'}, {status:503})
    const requestedId = new URL(request.url).searchParams.get('id')
    // Deterministic synthetic outage, only for the isolated ST08 preview.
    if (params.table === 'catalog_products' && requestedId === 'eq.eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee') {
      return HttpResponse.json({message:'synthetic catalogue outage'}, {status:503})
    }
    // Synthetic HTTP contract only, not a PostgREST database-semantic test.
    const expression = new URL(request.url).searchParams.get('or') ?? ''
    if (params.table === 'catalog_products' && expression.includes('FixtureStrength')) {
      const checks = ['50', '500', '3.5']
      const value = checks.find(v => expression.includes('strength.ilike.' + v + 'mg,'))
      if (!value || !expression.includes('and(or(') || !expression.includes('name_en.ilike.%FixtureStrength%')) {
        return HttpResponse.json({message:'synthetic strength contract mismatch'}, {status:400})
      }
      const fixture={...product,id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', name_ar:'صنف اختبار التركيز '+value, name_en:'FixtureStrength', strength:value+'mg'}
      return HttpResponse.json([fixture],{headers:{'content-range':'0-0/1'}})
    }
    const rows = params.table === 'catalog_products' ? [product] : []
    const url = new URL(request.url)
    if (params.table === 'catalog_products' && url.searchParams.has('id') && url.searchParams.get('id') !== `eq.${id}`) {
      return HttpResponse.json(url.searchParams.get('id') === `eq.${inquiryId}` ? inquiryProduct : null)
    }
    const single = request.headers.get('accept')?.includes('vnd.pgrst.object')
    return HttpResponse.json(single ? rows[0] ?? null : rows, { headers: { 'content-range': `0-${Math.max(0, rows.length - 1)}/${rows.length}` } })
  }),
  http.head('https://ybhrmcdlgyccywpmiucz.supabase.co/rest/v1/:table', () => new HttpResponse(null, {headers:{'content-range':'*/1'}})),
)
// Never forward an unrecognized request to the live backend or provider.
server.listen({ onUnhandledRequest: 'error' })
