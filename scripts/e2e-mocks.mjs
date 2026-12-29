// Loaded only by the CI preview process. Never imported by application code.
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
const id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
// Mirror the explicit public catalog projection: nullable SQL columns are
// present as null; the non-null JSON identity field is a string array.
const product = { id, category_id: null, name_ar: 'منتج اختبار اصطناعي', name_en: 'Synthetic product',
  generic_name: null, brand: null, manufacturer: null, manufacturer_country: null,
  barcode: null, active_ingredients: [], dosage_form: null, strength: null,
  status: 'approved', is_public: true, requires_prescription: false,
  store_code: null, pack_unit: null, image_url: null,
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }
const inquiryId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const inquiryProduct = { ...product, id: inquiryId, name_ar: 'صنف استفسار اصطناعي', requires_prescription: true }
// Dedicated search/identity fixtures for the neutral review-copy browser gate.
// These are deliberately invented records, not medicines/classifications from
// the live catalog. True means the existing conservative review restriction.
const reviewSearch = 'syntheticreviewfixture'
const reviewProducts = [
  ['10000000-0000-4000-8000-000000000001', 'سيناريو Dove اصطناعي', 'Dove'],
  ['10000000-0000-4000-8000-000000000002', 'سيناريو Sunsilk اصطناعي', 'Sunsilk'],
  ['10000000-0000-4000-8000-000000000003', 'سيناريو Minoxidil اصطناعي', 'Minoxidil'],
].map(([id, name_ar, name]) => ({
  ...product, id, name_ar, name_en: `${reviewSearch} ${name}`, requires_prescription: true,
}))
// Dedicated owner-independent synthetic navigation fixture. Only explicit
// numeric barcode searches for this marker enter this isolated branch.
const navigationBarcode = '9192939495969'
const navigationCategory = '10000000-0000-4000-8000-000000000010'
const navigationProduct = { ...product, id: '10000000-0000-4000-8000-000000000011',
  category_id: navigationCategory, barcode: navigationBarcode,
  name_ar: 'صنف تنقل اصطناعي', name_en: 'Synthetic navigation fixture' }
const server = setupServer(
  http.get('https://ybhrmcdlgyccywpmiucz.supabase.co/rest/v1/:table', ({ params, request }) => {
    if (process.env.E2E_DATA_UNAVAILABLE === 'true') return HttpResponse.json({message:'synthetic outage'}, {status:503})
    const url = new URL(request.url)
    const requestedId = url.searchParams.get('id')
    if (params.table === 'catalog_products' && requestedId === null &&
        url.searchParams.get('or')?.includes(`barcode.ilike.%${navigationBarcode}%`)) {
      const category = url.searchParams.get('category_id')
      const matches = category === null || category === `eq.${navigationCategory}`
      const offset = Number(url.searchParams.get('offset') ?? '0')
      const rows = matches && offset === 0 ? [navigationProduct] : []
      return HttpResponse.json(rows, { headers: { 'content-range': rows.length ? '0-0/1' : `*/${matches ? 1 : 0}` } })
    }
    // GET maybeSingle() receives an array from PostgREST and the SDK unwraps
    // it. Use the same exact-id filtering for either accepted response shape.
    const rows = params.table !== 'catalog_products' ? [] :
      requestedId === null ?
        (url.searchParams.get('or')?.includes(`%${reviewSearch}%`) ? reviewProducts : [product]) :
      requestedId === `eq.${id}` ? [product] :
      requestedId === `eq.${inquiryId}` ? [inquiryProduct] :
      reviewProducts.filter((candidate) => requestedId === `eq.${candidate.id}`)
    const single = request.headers.get('accept')?.includes('vnd.pgrst.object')
    return HttpResponse.json(single ? rows[0] ?? null : rows, { headers: { 'content-range': `0-${Math.max(0, rows.length - 1)}/${rows.length}` } })
  }),
  http.head('https://ybhrmcdlgyccywpmiucz.supabase.co/rest/v1/:table', () => new HttpResponse(null, {headers:{'content-range':'*/1'}})),
)
// Never forward an unrecognized request to the live backend or provider.
server.listen({ onUnhandledRequest: 'error' })
