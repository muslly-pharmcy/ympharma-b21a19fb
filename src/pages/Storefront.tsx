import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { motion } from 'framer-motion'
import { Package, MessageCircle, Sparkles, BookOpen, Droplets, Leaf } from 'lucide-react'
import { listProducts, listCategories } from '@/lib/catalog.functions'
import { PRODUCT_IMAGE_REFRESH_MS } from '@/lib/public-query-cache'
import { useDebounce } from '@/shared/hooks/useDebounce'
import { HealthBundles } from '@/components/store/HealthBundles'
import { HeroBanner, HeroSearch } from '@/components/store/HeroBanner'
import { CategoryGrid } from '@/components/store/CategoryGrid'
import { ProductCard, type StoreProduct } from '@/components/store/ProductCard'
import { Skeleton } from '@/components/skeletons/Skeleton'
import { PHARMACY } from '@/shared/branding'
import { GlassHero } from '@/shared/components/home/GlassHero'
import CategoriesGrid from '@/shared/components/home/CategoriesGrid'
import type { CatalogCategory, ListProductsResult } from '@/domain/catalog/schemas'

// The prescription privacy handoff is requested explicitly by the visitor.
// Keep its form, server-action stubs and animation code out of the initial storefront bundle.
const PrescriptionUploadModal = lazy(() =>
  import('@/components/store/PrescriptionUploadModal').then((module) => ({
    default: module.PrescriptionUploadModal,
  })),
)

const gridVariants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08, delayChildren: 0.05 } },
}

export default function Storefront({ initial }: { initial: { products: ListProductsResult; categories: CatalogCategory[] | undefined } }) {
  const [rawSearch, setRawSearch] = useState('')
  const [rxOpen, setRxOpen] = useState(false)
  const [categoryId, setCategoryId] = useState<string | undefined>(undefined)
  const heroRef = useRef<HTMLDivElement | null>(null)

  const search = useDebounce(rawSearch, 300)

  const productsFn = useServerFn(listProducts)
  const categoriesFn = useServerFn(listCategories)

  const { data: categories = [] } = useQuery({
    queryKey: ['storefront', 'categories'],
    queryFn: () => categoriesFn(),
    staleTime: 10 * 60_000,
    initialData: initial.categories,
  })

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['storefront', 'home-products', search, categoryId],
    queryFn: () =>
      productsFn({
        data: { search: search || undefined, categoryId, page: 1, pageSize: 8 },
      }),
    staleTime: 60_000,
    refetchInterval: PRODUCT_IMAGE_REFRESH_MS,
    initialData: !search && !categoryId ? initial.products : undefined,
    initialDataUpdatedAt: initial.products.unavailable ? 0 : undefined,
  })

  const products = useMemo(() => (data?.items ?? []) as unknown as StoreProduct[], [data])

  const categoryOptions = useMemo(
    () =>
      categories.map((c) => ({
        id: c.id,
        label: (c.name_ar ?? c.name_en ?? 'قسم') as string,
      })),
    [categories],
  )

  return (
    <div dir="rtl" className="musally-home min-h-screen pb-24 md:pb-0">
      {rxOpen && (
        <Suspense fallback={<div role="status" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 text-white">جارٍ فتح تعليمات مراجعة الوصفة…</div>}>
          <PrescriptionUploadModal open onClose={() => setRxOpen(false)} />
        </Suspense>
      )}

      <section className="px-4 pt-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <GlassHero search={<HeroSearch search={rawSearch} onSearchChange={setRawSearch} resultCount={data?.total ?? products.length} />} />
          <nav aria-label="الأقسام المختارة" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Link to="/shop" search={{ q: 'بشرة', page: 1 }} className="musally-category press-scale">
              <span className="musally-tile-icon" aria-hidden="true"><Droplets className="h-5 w-5" /></span>
              <span>العناية بالبشرة</span>
            </Link>
            <Link to="/shop" search={{ q: 'شعر', page: 1 }} className="musally-category press-scale">
              <span className="musally-tile-icon" aria-hidden="true"><Leaf className="h-5 w-5" /></span>
              <span>العناية بالشعر</span>
            </Link>
            <a href="https://guide.muslly.com/" target="_blank" rel="noopener noreferrer" className="musally-category press-scale">
              <span className="musally-tile-icon" aria-hidden="true"><BookOpen className="h-5 w-5" /></span>
              <span>دليل الدواء اليمني</span>
            </a>
            <Link to="/ai-chat" className="musally-category press-scale">
              <span className="musally-tile-icon" aria-hidden="true"><MessageCircle className="h-5 w-5" /></span>
              <span>البحث عن دواء</span>
            </Link>
          </nav>
        </div>
      </section>

      <section className="mx-auto mt-5 max-w-6xl px-4 sm:px-6">
        <div className="musally-category flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <p className="text-xs font-bold text-primary">عناية المصلي للنساء</p>
            <h2 className="mt-1 text-xl font-bold">العناية والجمال، على طريقتكِ</h2>
            <p className="musally-copy mt-1 text-sm">روتين للبشرة، نصائح لإدارة الوزن، وتواصل مباشر مع الصيدلية.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={PHARMACY.whatsappUrl} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white">كلمينا على واتساب</a>
            <Link to="/women-care" className="musally-action">اكتشفي قسم العناية</Link>
          </div>
        </div>
      </section>

      <div ref={heroRef}>
        <HeroBanner
          categories={categoryOptions}
          activeCategoryId={categoryId}
          onCategoryChange={setCategoryId}
          onUploadRx={() => setRxOpen(true)}
        />
      </div>

      <CategoryGrid
        categories={categoryOptions}
        activeCategoryId={categoryId}
        onSelect={setCategoryId}
      />

      {/* Products */}
      <section id="storefront-results" className="scroll-mt-20 px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-black text-foreground">
              <Sparkles className="h-4 w-4 text-primary" />
              {search ? 'نتائج البحث' : 'منتجات مختارة'}
            </h2>
            <Link
              to="/shop"
              search={{ page: 1 }}
              className="text-sm font-bold text-primary hover:underline"
            >
              عرض كل المنتجات ←
            </Link>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-72 rounded-3xl" />
              ))}
            </div>
          ) : isError || data?.unavailable ? (
            <div role="status" className="rounded-2xl border bg-white p-5 text-center text-sm">
              <p>تعذّر تحميل المنتجات الآن. يمكنك سؤال الصيدلية عن التوفر مباشرة.</p>
              <div className="mt-2 flex flex-wrap justify-center gap-4">
                <button type="button" className="text-primary underline" onClick={() => void refetch()}>أعد المحاولة</button>
                <a href={PHARMACY.whatsappUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline">تواصل على واتساب</a>
              </div>
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-3xl border border-white/30 bg-white/70 py-16 text-center text-muted-foreground shadow-xl backdrop-blur-xl dark:bg-slate-900/70">
              <Package className="mx-auto mb-3 h-10 w-10 opacity-50" />
              لا توجد نتائج مطابقة.
              {search && <a href={PHARMACY.whatsappUrl} target="_blank" rel="noopener noreferrer" className="ms-2 font-semibold text-primary underline">اسأل الصيدلية مباشرة</a>}
            </div>
          ) : (
            <motion.div
              variants={gridVariants}
              initial={false}
              animate="show"
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
            >
              {products.map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} />
              ))}
            </motion.div>
          )}
        </div>
      </section>

      <section className="px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <CategoriesGrid categories={categories} />
        </div>
      </section>

      <HealthBundles />

      {/* Consultation CTA */}
      <section className="px-4 pb-14 pt-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ type: 'spring', stiffness: 130, damping: 20 }}
          className="relative isolate mx-auto flex max-w-6xl flex-col items-center gap-4 overflow-hidden rounded-[2rem] border border-white/30 bg-gradient-to-r from-emerald-600/10 via-teal-500/10 to-cyan-500/10 p-8 text-center shadow-2xl backdrop-blur-xl dark:border-white/10"
        >
          <span className="mesh-drift pointer-events-none absolute -top-20 right-1/4 -z-10 h-56 w-56 rounded-full bg-teal-400/25 blur-3xl" />
          <MessageCircle className="h-8 w-8 text-primary" />
          <h2 className="text-xl font-black text-foreground">تحتاج مساعدة في اختيار الدواء؟</h2>
          <p className="max-w-xl text-sm text-muted-foreground">
            أرسل استفسارك للصيدلية لمراجعة الصنف وطريقة الاستخدام والتنبيهات الدوائية.
          </p>
          <Link
            to="/contact"
            className="press-scale rounded-2xl bg-primary px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg shadow-primary/25"
          >
            تواصل معنا
          </Link>
        </motion.div>
      </section>
    </div>
  )
}
