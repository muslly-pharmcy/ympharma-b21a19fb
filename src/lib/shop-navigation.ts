// Public navigation is deliberately forgiving for malformed page links but
// does not silently replace an invalid medicine filter with unrelated results.
export const MAX_PUBLIC_CATALOG_PAGE = 10_000
export const SHOP_PAGE_SIZE = 24
export interface ShopSearch {
  q?: string
  cat?: string
  page?: number
  invalidFilter?: true
}
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export function parseShopSearch(raw: unknown): ShopSearch {
  const x = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  // TanStack merges validated search with raw URL search. Explicit undefined
  // clears malformed raw keys instead of leaking them to the loader.
  const out: ShopSearch = { q: undefined, cat: undefined, page: undefined, invalidFilter: undefined }
  if (x.q !== undefined && x.q !== null) {
    const q = typeof x.q === 'string' ? x.q : typeof x.q === 'number' && Number.isSafeInteger(x.q) && x.q >= 0 ? String(x.q) : null
    if (q === null || q.trim().length > 200) out.invalidFilter = true
    else if (q.trim()) out.q = q.trim()
  }
  if (x.cat !== undefined && x.cat !== null && x.cat !== '') {
    if (typeof x.cat !== 'string' || !uuid.test(x.cat)) out.invalidFilter = true
    else out.cat = x.cat
  }
  const page = typeof x.page === 'number' ? x.page :
    typeof x.page === 'string' && /^\d{1,5}$/.test(x.page) ? Number(x.page) : 1
  if (Number.isSafeInteger(page) && page > 1 && page <= MAX_PUBLIC_CATALOG_PAGE) out.page = page
  // The router may revalidate an already normalized invalid search; keep the
  // denial until a deliberate form/filter navigation clears it.
  if (x.invalidFilter === true || x.invalidFilter === 'true') out.invalidFilter = true
  return out
}
export function shopPageCount(total: number) {
  return Math.min(MAX_PUBLIC_CATALOG_PAGE, Math.max(1, Math.ceil(total / SHOP_PAGE_SIZE)))
}
export function shopPageSeo(search: ShopSearch, total: number | undefined) {
  const page = search.page ?? 1
  const indexable = !search.invalidFilter && !search.q && !search.cat &&
    (total === undefined || (Number.isSafeInteger(total) && total >= 0 && page <= shopPageCount(total)))
  return { canonical: indexable && page > 1 ? 'https://muslly.com/shop?page=' + page : 'https://muslly.com/shop',
    noindex: !indexable }
}
