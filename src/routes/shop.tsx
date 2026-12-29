import { productReviewRequired, PRODUCT_REVIEW_NOTICE, PRODUCT_REVIEW_PRIVACY } from '@/lib/product-review-copy'
import { LocalCareStart } from '@/components/store/LocalCareStart'
import { ProductImage } from '@/components/store/ProductImage'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search, PackageSearch, X, BookOpen, MessageCircle } from 'lucide-react'
import { parseShopSearch, shopPageCount, type ShopSearch } from '@/lib/shop-navigation'
import { listProducts, listCategories } from '@/lib/catalog.functions'
import { PRODUCT_IMAGE_REFRESH_MS } from '@/lib/public-query-cache'
import { ProductInquiryLink } from '@/components/store/ProductInquiryLink'
import { ProductGuideLink } from '@/components/store/ProductGuideLink'
import { arrangeShopSections } from '@/lib/shop-sections'
import type { PublicCatalogProduct } from '@/domain/catalog/schemas'
import {
  EmptyState as SharedEmptyState,
  ErrorState,
  ProductGridSkeleton,
} from '@/shared/components/StateViews'

export const Route = createFileRoute('/shop')({
  validateSearch: (raw) => parseShopSearch(raw),
  head: () => ({
    meta: [
      { title: 'متجر صيدلية المصلي — منتجات صحية' },
      {
        name: 'description',
        content:
          'تصفح المنتجات الصحية والعناية الشخصية والفيتامينات في صيدلية المصلي بعدن، مع مراجعة الطلب وتأكيد السعر والتوفر قبل التوصيل.',
      },
      { property: 'og:title', content: 'متجر صيدلية المصلي' },
      { property: 'og:description', content: 'تصفح منتجات صيدلية المصلي في عدن، مع تأكيد السعر والتوفر ومراجعة الطلب قبل التوصيل.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
    links: [{ rel: 'canonical', href: 'https://muslly.com/shop' }],
  }),
  loaderDeps: ({ search }) => ({ q: search.q, cat: search.cat, page: search.page, invalidFilter: search.invalidFilter }),
  loader: async ({ deps: search }) => {
    const [products, categories] = await Promise.all([
      search.invalidFilter ? Promise.resolve({ items: [], total: 0, page: search.page ?? 1, pageSize: 24, unavailable: false }) :
        listProducts({ data: { search: search.q, categoryId: search.cat, page: search.page, pageSize: 24, publicOnly: true } }),
      listCategories(),
    ])
    return { products, categories }
  },
  component: ShopPage,
})

const PAGE_SIZE = 24

function ShopPage() {
  const search = Route.useSearch()
  const initial = Route.useLoaderData()
  const navigate = useNavigate()
  const [q, setQ] = useState(search.q ?? '')
  useEffect(() => setQ(search.q ?? ''), [search.q])

  const { data, isFetching, isError, refetch, isRefetching } = useQuery({
    queryKey: ['storefront', 'products', search],
    queryFn: () =>
      listProducts({
        data: {
          search: search.q,
          categoryId: search.cat,
          page: search.page,
          pageSize: PAGE_SIZE,
          publicOnly: true,
        },
      }),
    enabled: !search.invalidFilter,
    staleTime: 30_000,
    refetchInterval: PRODUCT_IMAGE_REFRESH_MS,
    initialData: initial.products,
  })

  const { data: categories = [] } = useQuery({
    queryKey: ['storefront', 'categories'],
    queryFn: () => listCategories(),
    staleTime: 5 * 60_000,
    initialData: initial.categories,
  })

  const sections = arrangeShopSections(categories)
  const sectionSlugs = new Map(categories.map((c) => [c.id, c.slug]))
  const products = data?.items ?? []
  const total = data?.total ?? 0
  const pages = shopPageCount(total)
  const page = search.page ?? 1
  const firstPage: ShopSearch = { q: search.q, cat: search.cat }

  const setSearch = (patch: Partial<ShopSearch>) => {
    void navigate({ to: '/shop', search: { q: search.q, cat: search.cat, page: search.page, ...patch } })
  }

  return (
    <div className="min-h-screen bg-background dark:bg-slate-950" dir="rtl">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 pt-24 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-slate-50">متجر صيدلية المصلي</h1>
          <p role="status" aria-label="ملخص نتائج المتجر" aria-live="polite" aria-atomic="true" className="text-sm text-gray-600 dark:text-slate-300">
            {search.invalidFilter
              ? 'تعذّر عرض نتائج هذا الرابط'
              : isError || data?.unavailable
                ? 'تعذّر تحميل نتائج المتجر'
                : isFetching && products.length === 0
                  ? 'جارٍ تحميل نتائج المتجر…'
                  : total > 0
                    ? `${total.toLocaleString('ar-EG')} ${search.q || search.cat ? 'نتيجة مطابقة' : 'منتج في الكتالوج'}`
                    : search.q || search.cat
                      ? 'لا توجد نتائج لهذا البحث أو القسم'
                      : 'الكتالوج فارغ حالياً'}
          </p>
        </header>

        <LocalCareStart />

        <form
          onSubmit={(e) => {
            e.preventDefault()
            setSearch({ q: q.trim() || undefined, page: 1 })
          }}
          className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:flex-row"
        >
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              type="search"
              maxLength={200}
              aria-label="ابحث في الكتالوج بالعربية أو الإنجليزية"
              placeholder="ابحث بالعربية أو English: الاسم، الماركة، أو الباركود…"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 min-h-11 py-2 pr-9 pl-11 text-sm text-gray-900 outline-none placeholder:text-gray-500 focus:border-primary focus:bg-white dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:bg-slate-950"
            />
            {(q || search.q) && (
              <button type="button" aria-label="مسح البحث" onClick={() => { setQ(''); setSearch({ q: undefined, page: 1 }) }} className="absolute left-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="rounded-xl bg-primary px-5 py-2 text-sm font-medium text-white shadow-sm hover:opacity-90"
          >
            بحث
          </button>
        </form>

        <div className="grid gap-2 sm:grid-cols-2">
          <Link to="/ai-chat" className="flex min-h-12 items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 font-semibold text-primary"><BookOpen className="h-5 w-5 shrink-0" aria-hidden="true" /> دليل الأدوية المراجع</Link>
          <Link to="/contact" className="flex min-h-12 items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 font-semibold text-primary"><MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" /> تواصل مع الصيدلي</Link>
        </div>

        <nav aria-label="أقسام المتجر" className="space-y-3">
          <ul className="flex flex-wrap gap-2">
            <li>
              <SectionChip active={!search.cat} onSelect={() => setSearch({ cat: undefined, page: 1 })}>
                كل الأقسام
              </SectionChip>
            </li>
            {sections.ordered.map((c) => (
              <li key={c.id}>
                <SectionChip active={search.cat === c.id} onSelect={() => setSearch({ cat: c.id, page: 1 })}>
                  {c.name_ar}
                </SectionChip>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2 border-t border-primary/15 pt-3">
            <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">قسم مستقل:</span>
            {sections.womenCare && (
              <SectionChip
                active={search.cat === sections.womenCare.id}
                onSelect={() => setSearch({ cat: sections.womenCare?.id, page: 1 })}
              >
                {sections.womenCare.name_ar}
              </SectionChip>
            )}
            <Link
              to="/women-care"
              className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-bold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              صفحة عناية المرأة
            </Link>
          </div>
        </nav>

        {search.invalidFilter ? (
          <SharedEmptyState title="رابط البحث غير صالح" description="أدخل اسم الصنف أو اختر القسم من جديد."
            action={<Link to="/shop" search={{}} className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-white">مسح الفلاتر</Link>} />
        ) : isError || data?.unavailable ? (
          <div className="space-y-3"><ErrorState
            onRetry={() => void refetch()}
            isRetrying={isRefetching}
            description="تعذّر جلب قائمة المنتجات. تحقّق من الاتصال ثم أعد المحاولة."
          />
          {page > 1 && <Link to="/shop" search={firstPage} className="inline-flex min-h-11 items-center rounded-lg border px-4 text-primary">العودة إلى أول صفحة</Link>}
          </div>
        ) : isFetching && products.length === 0 ? (
          <ProductGridSkeleton count={8} />
        ) : page > pages ? (
          <SharedEmptyState title="هذه الصفحة غير متاحة" description="انتقل إلى أول صفحة ضمن نفس البحث أو القسم."
            action={<Link to="/shop" search={firstPage} className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-white">العودة إلى أول صفحة</Link>} />
        ) : products.length === 0 ? (
          <SharedEmptyState
            icon={<PackageSearch className="h-8 w-8 text-gray-400 sm:h-10 sm:w-10" />}
            title={search.q || search.cat ? 'لا توجد نتائج مطابقة' : 'لا توجد منتجات حالياً'}
            description={
              search.q || search.cat
                ? 'جرّب تعديل كلمة البحث أو اختيار فئة أخرى.'
                : 'سيتم إضافة المنتجات قريباً.'
            }
            action={
              (search.q || search.cat) && (
                <button
                  type="button"
                  onClick={() => {
                    setQ('')
                    void navigate({ to: '/shop', search: {} })
                  }}
                  className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90"
                >
                  مسح الفلاتر
                </button>
              )
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} sectionSlug={sectionSlugs.get(p.category_id ?? '') ?? null} />
              ))}
            </div>
            <Pagination
              page={search.page ?? 1}
              pages={pages}
              onChange={(page) => setSearch({ page: page === 1 ? undefined : page })}
            />
          </>
        )}
      </div>
    </div>
  )
}

function SectionChip({
  active,
  onSelect,
  children,
}: {
  active: boolean
  onSelect: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={
        'inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ' +
        (active
          ? 'border-primary bg-primary text-white'
          : 'border-primary/25 bg-white text-gray-900 hover:border-primary/60 dark:border-white/15 dark:bg-slate-900 dark:text-slate-100')
      }
    >
      {children}
    </button>
  )
}

function ProductCard({ product, sectionSlug }: { product: PublicCatalogProduct; sectionSlug: string | null }) {
  const reviewOnly = productReviewRequired(product.requires_prescription)
  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white text-gray-900 shadow-sm dark:border-white/10 dark:bg-slate-900 dark:text-slate-100 transition hover:border-primary/40 hover:shadow-md">
      <Link
        to="/product/$productId"
        params={{ productId: product.id }}
        className="flex min-w-0 flex-1 flex-col p-2 sm:p-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
      >
        <ProductImage
          product={product}
          alt={product.name_ar ?? 'منتج'}
          rounded="rounded-xl"
          className="mb-3 aspect-[4/3] w-full sm:aspect-square"
          approvedOnly
          sectionSlug={sectionSlug}
        />
        <h2 className="line-clamp-2 text-sm font-bold leading-6">{product.name_ar}</h2>
        {product.name_en && (
          <p dir="ltr" lang="en" className="mt-0.5 line-clamp-1 text-right text-xs text-gray-600 dark:text-slate-300">
            {product.name_en}
          </p>
        )}
        <p className="mt-1 line-clamp-1 text-xs text-gray-600 dark:text-slate-300">
          {[product.brand, product.strength].filter(Boolean).join(' · ') || '—'}
        </p>
      </Link>
      <div className="space-y-2 px-2 pb-2 sm:px-3 sm:pb-3">
        <ProductGuideLink productId={product.id} name={product.name_ar ?? product.name_en ?? 'الصنف'} />
        {reviewOnly && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            {PRODUCT_REVIEW_NOTICE} {PRODUCT_REVIEW_PRIVACY}
          </p>
        )}
        <ProductInquiryLink productName={product.name_ar} />
      </div>
    </article>
  )
}

function Pagination({
  page,
  pages,
  onChange,
}: {
  page: number
  pages: number
  onChange: (p: number) => void
}) {
  if (pages <= 1) return null
  return (
    <nav aria-label="صفحات المتجر" className="flex flex-wrap items-center justify-center gap-2 pt-2">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        className="min-h-11 min-w-11 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
      >
        السابق
      </button>
      <span role="status" aria-live="polite" aria-atomic="true" className="text-sm text-gray-600 dark:text-slate-300">
        صفحة {page} من {pages}
      </span>
      <button
        type="button"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
        className="min-h-11 min-w-11 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
      >
        التالي
      </button>
    </nav>
  )
}
