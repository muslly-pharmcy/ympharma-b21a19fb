import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQuery, onlineManager } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import { Search, Package, Pill } from 'lucide-react'
import { PHARMACY } from '@/shared/branding'
import { ProductImage } from '@/components/store/ProductImage'
import { ProductGuideLink } from '@/components/store/ProductGuideLink'
import { z } from 'zod'
import { listProducts } from '@/lib/catalog.functions'
import { PRODUCT_IMAGE_REFRESH_MS } from '@/lib/public-query-cache'

const PAGE_SIZE = 24
const subscribeOnline = (onChange: () => void) => onlineManager.subscribe(onChange)
const getOnline = () => onlineManager.isOnline()
const getServerOnline = () => true

// Display only recorded public catalogue fields. Blank or malformed data is
// unknown, not an inferred strength, salt, dosage form, or equivalence.
function recordedText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

const searchSchema = z.object({
  q: z.string().max(200).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).optional().catch(undefined),
})

export const Route = createFileRoute('/search')({
  validateSearch: (raw) => searchSchema.parse(raw),
  head: () => ({
    meta: [
      { title: 'البحث — صيدلية المصلي' },
      { name: 'robots', content: 'noindex, follow' },
      {
        name: 'description',
        content: 'ابحث عن الأدوية والمنتجات الصحية والخدمات في صيدلية المصلي.',
      },
      { property: 'og:title', content: 'البحث — صيدلية المصلي' },
      { property: 'og:url', content: 'https://muslly.com/search' },
    ],
    links: [{ rel: 'canonical', href: 'https://muslly.com/search' }],
  }),
  component: SearchPage,
})

const SERVICES: Array<{ label: string; desc: string; to: string; keywords: string[] }> = [
  { label: 'استفسار عن تسليم الوصفة', desc: 'اسأل الصيدلي عن قناة التسليم المعتمدة دون مشاركة بيانات صحية هنا', to: '/contact', keywords: ['وصفة', 'مسح', 'صور', 'prescription'] },
  { label: 'البحث عن دواء', desc: 'ابحث عن بطاقة الصنف أو تواصل مع الصيدلية', to: '/ai-chat', keywords: ['استشارة', 'سؤال', 'صيدلي', 'chat'] },
  { label: 'طلب توصيل دواء', desc: 'نموذج طلب دواء إلى منزلك', to: '/request', keywords: ['توصيل', 'طلب', 'دواء', 'delivery'] },
  { label: 'من نحن', desc: 'تعرف على صيدلية المصلي', to: '/about', keywords: ['عن', 'نحن', 'صيدلية', 'about'] },
  { label: 'تواصل معنا', desc: 'الهاتف والعنوان وساعات العمل', to: '/contact', keywords: ['تواصل', 'هاتف', 'عنوان', 'contact'] },
]

function SearchPage() {
  const { q: initial, page = 1 } = Route.useSearch()
  const navigate = useNavigate()
  const online = useSyncExternalStore(subscribeOnline, getOnline, getServerOnline)
  const query = (initial ?? '').trim()

  const { data, isFetching, isError, isPaused, refetch } = useQuery({
    queryKey: ['search-products', query, page],
    queryFn: () =>
      listProducts({
        data: { search: query, page, pageSize: PAGE_SIZE, publicOnly: true },
      }),
    enabled: query.length >= 2,
    staleTime: 30_000,
    refetchOnReconnect: 'always',
    refetchInterval: PRODUCT_IMAGE_REFRESH_MS,
  })

  const disconnected = isPaused || !online
  const products = data?.items ?? []
  const total = data?.total ?? 0
  const pages = Math.min(10_000, Math.max(1, Math.ceil(total / PAGE_SIZE)))
  const services = query.length
    ? SERVICES.filter((s) =>
        [s.label, s.desc, ...s.keywords].some((k) =>
          k.toLowerCase().includes(query.toLowerCase()),
        ),
      )
    : SERVICES

  return (
    <div dir="rtl" className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="mb-4 text-2xl font-black text-gray-900 md:text-3xl">البحث في الموقع</h1>

      <form
        key={query}
        role="search"
        className="flex items-center gap-2 rounded-2xl border border-primary/20 bg-white p-2 shadow-sm"
        onSubmit={(e) => {
          e.preventDefault()
          const submitted = String(new FormData(e.currentTarget).get('q') ?? '').trim()
          void navigate({ to: '/search', search: { q: submitted || undefined, page: undefined } })
        }}
      >
        <Search aria-hidden="true" className="mx-2 h-5 w-5 text-primary" />
        <input
          defaultValue={query}
          name="q"
          type="search"
          maxLength={200}
          aria-label="ابحث في منتجات وخدمات صيدلية المصلي"
          placeholder="ابحث عن دواء، خدمة، منتج..."
          className="flex-1 bg-transparent px-2 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        />
        <button
          type="submit"
          className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
        >
          بحث
        </button>
      </form>

      {query.length > 0 && query.length < 2 && (
        <p className="mt-6 text-sm text-gray-500">اكتب حرفين على الأقل للبحث.</p>
      )}

      {/* Services */}
      <section className="mt-8">
        <h2 className="mb-3 text-lg font-bold text-gray-900">الخدمات المطابقة</h2>
        {services.length === 0 ? (
          <p className="text-sm text-gray-500">لا توجد خدمة مطابقة.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s) => (
              <Link
                key={s.to}
                to={s.to}
                className="rounded-2xl border border-primary/10 bg-white p-4 transition hover:border-primary/30 hover:shadow-sm"
              >
                <div className="mb-2 flex items-center gap-2 text-primary">
                  <Package className="h-4 w-4" />
                  <span className="font-semibold text-gray-900">{s.label}</span>
                </div>
                <p className="text-xs text-gray-600">{s.desc}</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Products */}
      <section className="mt-10">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-gray-900">
          <Pill className="h-5 w-5 text-primary" />
          الأدوية والمنتجات {!isError && data && !data.unavailable && (!(disconnected || isFetching) || products.length > 0) && `(${total})`}
        </h2>
        {query.length < 2 ? (
          <p className="text-sm text-gray-500">اكتب اسم دواء لعرض النتائج.</p>
        ) : disconnected && (!data || products.length === 0) ? (
          <p role="status" className="rounded-2xl bg-white/70 p-6 text-center text-sm text-gray-500">
            الاتصال غير متاح الآن. لم نتمكن من تأكيد نتيجة البحث.
          </p>
        ) : isFetching && (!data || products.length === 0) ? (
          <p className="text-sm text-gray-500">جاري البحث...</p>
        ) : isError || data?.unavailable ? (
          <div role="status" className="rounded-2xl bg-white/70 p-6 text-center text-sm">
            تعذّر البحث الآن. <button type="button" className="text-primary underline" onClick={() => void refetch()}>أعد المحاولة</button>
          </div>
        ) : page > pages && total > 0 ? (
          <p className="text-sm text-gray-500">
            هذه الصفحة غير متاحة.{' '}
            <Link to="/search" search={{ q: query }} className="text-primary underline">
              العودة إلى أول صفحة
            </Link>
          </p>
        ) : products.length === 0 ? (
          <div className="rounded-2xl bg-white/70 p-6 text-center text-sm text-gray-500">
            <p>لم نجد اسمًا مطابقًا في الكتالوج. قد لا يكون التركيز أو الشكل مسجلًا. جرّب اسم الصنف فقط،
              وتحقّق من التركيز المطلوب والتوفر مع الصيدلي.</p>
            <a href={PHARMACY.whatsappUrl} target="_blank" rel="noopener noreferrer" className="mx-1 text-primary underline">
              اسأل الصيدلية مباشرة على واتساب
            </a>.
          </div>
        ) : (
          <>
            {(disconnected || isFetching) && (
              <p role="status" className="mb-3 text-sm text-muted-foreground">
                نتائج محفوظة سابقًا؛ {disconnected ? 'لم نستطع تحديثها.' : 'جاري تحديثها.'} تحقّق من التوفر مع الصيدلي.
              </p>
            )}
            <p className="mb-3 text-sm text-muted-foreground">
              النتائج للبحث وليست بدائل علاجية. بيانات الكتالوج قد تكون ناقصة؛ تحقّق من العبوة مع الصيدلي.
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((p) => {
                const arabic = recordedText(p.name_ar)
                const english = recordedText(p.name_en)
                const name = arabic ?? english ?? 'صنف'
                const brand = recordedText(p.brand)
                const strength = recordedText(p.strength)
                const form = recordedText(p.dosage_form)
                const generic = recordedText(p.generic_name)
                const manufacturer = recordedText(p.manufacturer)
                return (
                  <article key={p.id} className="space-y-2 rounded-2xl border border-primary/10 bg-white p-3 hover:border-primary/30 dark:bg-slate-900">
                    <Link
                      to="/product/$productId"
                      params={{ productId: p.id }}
                      className="flex gap-3"
                    >
                      <ProductImage
                        product={p}
                        alt={name}
                        rounded="rounded-xl"
                        className="h-20 w-20 shrink-0"
                        approvedOnly
                      />
                      <div className="min-w-0">
                        <p dir="auto" className="break-words font-semibold text-foreground">{name}</p>
                        {arabic && english && english !== arabic && <p dir="auto" className="break-words text-xs text-muted-foreground">{english}</p>}
                        {brand && <p dir="auto" className="mt-1 break-words text-xs text-primary">{brand}</p>}
                        <dl className="mt-2 space-y-1 text-xs text-muted-foreground">
                          <div className="flex flex-wrap gap-x-1">
                            <dt className="font-semibold">التركيز:</dt>
                            <dd dir="auto" className="min-w-0 break-words">{strength ?? 'غير مسجل'}</dd>
                          </div>
                          <div className="flex flex-wrap gap-x-1">
                            <dt className="font-semibold">الشكل الدوائي:</dt>
                            <dd dir="auto" className="min-w-0 break-words">{form ?? 'غير مسجل'}</dd>
                          </div>
                          {generic && <div className="flex flex-wrap gap-x-1">
                            <dt className="font-semibold">الاسم العلمي:</dt>
                            <dd dir="auto" className="min-w-0 break-words">{generic}</dd>
                          </div>}
                          {manufacturer && <div className="flex flex-wrap gap-x-1">
                            <dt className="font-semibold">المصنّع:</dt>
                            <dd dir="auto" className="min-w-0 break-words">{manufacturer}</dd>
                          </div>}
                        </dl>
                      </div>
                    </Link>
                    <ProductGuideLink productId={p.id} name={name} />
                  </article>
                )
              })}
            </div>
          </>
        )}
        {query.length >= 2 && !isError && !data?.unavailable && pages > 1 && page <= pages && (
          <nav aria-label="صفحات نتائج البحث" className="mt-6 flex items-center gap-4">
            {page > 1 && (
              <Link to="/search" search={{ q: query, page: page - 1 }} className="text-primary underline">
                الصفحة السابقة
              </Link>
            )}
            <span>صفحة {page} من {pages}</span>
            {page < pages && (
              <Link to="/search" search={{ q: query, page: page + 1 }} className="text-primary underline">
                الصفحة التالية
              </Link>
            )}
          </nav>
        )}
      </section>
    </div>
  )
}
