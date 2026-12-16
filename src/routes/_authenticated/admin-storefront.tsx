import { createFileRoute, Link } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { ArrowDown, ArrowUp, ImageOff, Loader2, Trash2, Upload } from 'lucide-react'
import {
  approveProductImage,
  deleteProductImage,
  listAdminProductImages,
  uploadProductImage,
} from '@/lib/catalog-media.functions'
import { listCategories } from '@/lib/catalog.functions'
import { listStoreProductsAdmin } from '@/lib/store-admin.functions'
import { saveShopSections } from '@/lib/shop-sections.functions'
import { arrangeShopSections } from '@/lib/shop-sections'

export const Route = createFileRoute('/_authenticated/admin-storefront')({
  head: () => ({
    meta: [
      { title: 'صور وأقسام المتجر — MUSLLY AI OS' },
      { name: 'description', content: 'رفع واعتماد صور المنتجات وترتيب أقسام المتجر العام.' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: AdminStorefrontPage,
})

const panel = 'rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900 sm:p-6'
const TABS = [
  { id: 'images', label: 'صور المنتجات' },
  { id: 'sections', label: 'ترتيب الأقسام' },
] as const
type TabId = (typeof TABS)[number]['id']

function AdminStorefrontPage() {
  const [tab, setTab] = useState<TabId>('images')
  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 text-slate-900 dark:text-slate-100" dir="rtl">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">صور وأقسام المتجر</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          ما تعتمده هنا يظهر مباشرة في المتجر العام. الصنف بلا صورة معتمدة يبقى بمربع محايد.
        </p>
      </header>
      <div role="tablist" aria-label="أقسام اللوحة" className="flex gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`min-h-11 rounded-full border px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              tab === t.id
                ? 'border-primary bg-primary text-white'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'images' ? <ImagesTab /> : <SectionsTab />}
      </div>
    </div>
  )
}

function ImagesTab() {
  const [term, setTerm] = useState('')
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const list = useServerFn(listStoreProductsAdmin)
  const query = useQuery({
    queryKey: ['admin-storefront', 'products', search],
    queryFn: () => list({ data: { search: search || undefined, limit: 30, offset: 0 } }),
    staleTime: 60_000,
  })
  const items = query.data?.items ?? []

  return (
    <section className={panel}>
      <form
        className="mb-4 flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault()
          setSearch(term.trim())
        }}
      >
        <label htmlFor="storefront-product-search" className="sr-only">ابحث عن صنف</label>
        <input
          id="storefront-product-search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="ابحث بالاسم أو الكود أو الباركود"
          className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
        />
        <button type="submit" className="min-h-11 rounded-xl bg-primary px-5 text-sm font-medium text-white">بحث</button>
      </form>
      {query.isError ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          تعذر تحميل الأصناف: {query.error instanceof Error ? query.error.message : 'خطأ غير معروف'}
        </p>
      ) : query.isLoading ? (
        <p className="text-sm text-slate-600 dark:text-slate-300">جاري تحميل الأصناف…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-slate-600 dark:text-slate-300">لا توجد أصناف مطابقة.</p>
      ) : (
        <ul className="divide-y divide-slate-200 dark:divide-slate-700">
          {items.map((row) => {
            if (!row.id) return null
            const id = row.id
            const open = openId === id
            return (
              <li key={id} className="py-3">
                <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                  {row.primary_image_url ? (
                    <img src={row.primary_image_url} alt="" className="h-12 w-12 rounded-lg object-contain" />
                  ) : (
                    <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <ImageOff className="h-5 w-5" aria-hidden="true" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{row.name ?? '—'}</p>
                    <p className="truncate text-xs text-slate-600 dark:text-slate-400">
                      {row.store_code ?? '—'} · {row.primary_image_url ? 'له صورة' : 'لا توجد صورة'}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : id)}
                    className="min-h-11 rounded-xl border border-slate-300 px-3 text-sm hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800"
                  >
                    {open ? 'إغلاق' : 'إدارة الصور'}
                  </button>
                </div>
                {open && <ProductImages productId={id} productName={row.name ?? 'الصنف'} />}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function ProductImages({ productId, productName }: { productId: string; productName: string }) {
  const qc = useQueryClient()
  const listFn = useServerFn(listAdminProductImages)
  const uploadFn = useServerFn(uploadProductImage)
  const approveFn = useServerFn(approveProductImage)
  const deleteFn = useServerFn(deleteProductImage)
  const images = useQuery({
    queryKey: ['admin-storefront', 'images', productId],
    queryFn: () => listFn({ data: { productId } }),
  })
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin-storefront'] })
    void qc.invalidateQueries({ queryKey: ['admin-inventory'] })
    void qc.invalidateQueries({ queryKey: ['catalog'] })
    void qc.invalidateQueries({ queryKey: ['storefront'] })
  }
  const onError = (e: Error) => toast.error(e.message)
  const upload = useMutation({
    mutationFn: (file: File) => {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('اختر صورة JPEG أو PNG أو WebP')
      if (file.size === 0 || file.size > 5 * 1024 * 1024) throw new Error('حجم الصورة يجب ألا يتجاوز 5 ميغابايت')
      const form = new FormData()
      form.set('productId', productId)
      form.set('kind', (images.data?.length ?? 0) === 0 ? 'primary' : 'gallery')
      form.set('file', file)
      return uploadFn({ data: form })
    },
    onSuccess: (result) => {
      toast.success(result.status === 'approved' ? 'تم رفع الصورة واعتمادها' : 'تم رفع الصورة وهي بانتظار المراجعة')
      refresh()
    },
    onError,
  })
  const approve = useMutation({
    mutationFn: (mediaId: string) => approveFn({ data: { mediaId } }),
    onSuccess: () => { toast.success('تم اعتماد الصورة'); refresh() },
    onError,
  })
  const remove = useMutation({
    mutationFn: (mediaId: string) => deleteFn({ data: { mediaId } }),
    onSuccess: () => { toast.success('تم حذف الصورة'); refresh() },
    onError,
  })
  const busy = upload.isPending || approve.isPending || remove.isPending

  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600 dark:text-slate-300">
          صورة العبوة الفعلية لهذا الصنف فقط — JPEG أو PNG أو WebP حتى 5 ميغابايت.
        </p>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-white focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary">
          {upload.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
          {upload.isPending ? 'جارٍ الرفع…' : 'رفع صورة'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label={`رفع صورة: ${productName}`}
            disabled={busy || images.isLoading}
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) upload.mutate(file)
              e.target.value = ''
            }}
          />
        </label>
      </div>
      {images.isError ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          تعذر تحميل الصور: {images.error instanceof Error ? images.error.message : 'خطأ غير معروف'}
        </p>
      ) : images.isLoading ? (
        <p className="text-sm text-slate-600 dark:text-slate-300">جاري تحميل الصور…</p>
      ) : (images.data?.length ?? 0) === 0 ? (
        <p className="text-sm text-slate-600 dark:text-slate-300">لا توجد صور بعد. المتجر يعرض مربعاً محايداً لهذا الصنف.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(images.data ?? []).map((image) => (
            <li key={image.id} className="rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
              {image.url ? (
                <img src={image.url} alt={image.alt ?? ''} className="aspect-square w-full rounded-lg object-contain" />
              ) : (
                <div className="flex aspect-square items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-500 dark:bg-slate-800">المعاينة غير متاحة</div>
              )}
              <p className="mt-2 text-xs">
                {image.kind === 'primary' ? 'رئيسية' : 'إضافية'} ·{' '}
                {image.status === 'approved' ? 'معتمدة' : image.status === 'pending' ? 'بانتظار الاعتماد' : 'غير منشورة'}
              </p>
              <div className="mt-2 flex items-center justify-between gap-1">
                {image.status === 'pending' && image.canApprove ? (
                  <button type="button" disabled={busy} onClick={() => approve.mutate(image.id)} className="min-h-11 rounded-lg px-3 text-xs font-medium text-primary hover:bg-primary/10 disabled:opacity-50">
                    اعتماد
                  </button>
                ) : <span />}
                <button type="button" disabled={busy} onClick={() => remove.mutate(image.id)} aria-label="حذف الصورة" className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function SectionsTab() {
  const qc = useQueryClient()
  const categories = useQuery({ queryKey: ['admin-storefront', 'categories'], queryFn: () => listCategories() })
  const saveFn = useServerFn(saveShopSections)
  const [order, setOrder] = useState<Array<{ slug: string; name_ar: string }>>([])
  const [dirty, setDirty] = useState(false)
  const arranged = categories.data ? arrangeShopSections(categories.data) : null

  useEffect(() => {
    if (categories.data && !dirty) {
      setOrder(arrangeShopSections(categories.data).ordered.map((c) => ({ slug: c.slug, name_ar: c.name_ar })))
    }
  }, [categories.data, dirty])

  const save = useMutation({
    mutationFn: () => saveFn({ data: { slugs: order.map((c) => c.slug) } }),
    onSuccess: () => {
      toast.success('تم حفظ ترتيب الأقسام')
      setDirty(false)
      void qc.invalidateQueries({ queryKey: ['admin-storefront', 'categories'] })
      void qc.invalidateQueries({ queryKey: ['storefront'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const move = (index: number, delta: number) => {
    const target = index + delta
    if (target < 0 || target >= order.length) return
    const next = [...order]
    const [item] = next.splice(index, 1)
    if (!item) return
    next.splice(target, 0, item)
    setOrder(next)
    setDirty(true)
  }

  return (
    <section className={panel}>
      {categories.isError ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">تعذر تحميل الأقسام.</p>
      ) : categories.isLoading ? (
        <p className="text-sm text-slate-600 dark:text-slate-300">جاري تحميل الأقسام…</p>
      ) : (
        <>
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
            «كل الأقسام» يبقى أولاً دائماً، ثم الأقسام بالترتيب الذي تحدده هنا.
          </p>
          <ol className="space-y-2">
            {order.map((section, index) => (
              <li key={section.slug} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950">
                <span className="w-6 text-center text-sm tabular-nums text-slate-500 dark:text-slate-400">{index + 1}</span>
                <span className="truncate text-sm font-medium">{section.name_ar}</span>
                <span className="flex gap-1">
                  <button type="button" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`تقديم ${section.name_ar}`} className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-300 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:hover:bg-slate-800">
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button type="button" disabled={index === order.length - 1} onClick={() => move(index, 1)} aria-label={`تأخير ${section.name_ar}`} className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-300 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:hover:bg-slate-800">
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                </span>
              </li>
            ))}
          </ol>
          {arranged?.womenCare && (
            <p className="mt-3 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-700 dark:border-slate-600 dark:text-slate-200">
              «{arranged.womenCare.name_ar}» قسم مستقل يظهر في سطره الخاص ولا يدخل في هذا الترتيب.
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" disabled={!dirty || save.isPending} onClick={() => save.mutate()} className="min-h-11 rounded-xl bg-primary px-5 text-sm font-medium text-white disabled:opacity-50">
              {save.isPending ? 'جارٍ الحفظ…' : 'حفظ الترتيب'}
            </button>
            <Link to="/shop" className="text-sm text-primary underline">فتح المتجر</Link>
          </div>
        </>
      )}
    </section>
  )
}
