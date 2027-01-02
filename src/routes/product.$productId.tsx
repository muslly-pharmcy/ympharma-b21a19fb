import { createFileRoute, Link, useNavigate, useRouter, notFound } from '@tanstack/react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  ArrowRight,
  ShoppingCart,
  ShieldCheck,
  Truck,
  RotateCcw,
} from 'lucide-react'
import { getProduct } from '@/lib/catalog.functions'
import { listProductImageUrls } from '@/lib/storefront.functions'
import { PRODUCT_IMAGE_REFRESH_MS } from '@/lib/public-query-cache'
import { addToCart } from '@/lib/cart.functions'
import { useAuth } from '@/context/AuthContext'
import { addGuestLine } from '@/lib/guest-cart-store'
import { toast } from 'sonner'
import { ProductImage } from '@/components/store/ProductImage'
import { ProductInquiryLink } from '@/components/store/ProductInquiryLink'
import { ProductAiGuide } from '@/components/store/ProductAiGuide'
import { PharmacologyPanel } from '@/components/store/PharmacologyPanel'

export const Route = createFileRoute('/product/$productId')({
  parseParams: (p) => ({ productId: z.string().uuid().parse(p.productId) }),
  loader: async ({ params }) => {
    const res = await getProduct({ data: { id: params.productId } })
    // Let the router respond with an actual 404 instead of a soft-404 200 page.
    if (!res?.product) throw notFound()
    return { product: res.product, detail: res }
  },
  head: ({ params, loaderData }) => {
    const product = loaderData?.product
    const url = `https://muslly.com/product/${params.productId}`
    if (!product) {
      return {
        meta: [
          { title: 'تفاصيل المنتج — صيدلية المصلي' },
          { name: 'robots', content: 'noindex, follow' },
          { name: 'description', content: 'تفاصيل المنتج، السعر، والسياسات.' },
          { property: 'og:title', content: 'تفاصيل المنتج — صيدلية المصلي' },
          { property: 'og:description', content: 'تفاصيل المنتج، السعر، والسياسات.' },
          { property: 'og:type', content: 'website' },
          { name: 'twitter:card', content: 'summary' },
        ],
        links: [{ rel: 'canonical', href: url }],
      }
    }
    const name = product.name_ar || product.name_en || 'منتج'
    const description =
      [name, product.brand, product.strength, product.dosage_form]
        .filter(Boolean)
        .join(' · ') +
      ' — اطّلع على بيانات المنتج وعبوته في صيدلية المصلي بعدن؛ يُؤكّد السعر والتوفر عند مراجعة الطلب.'
    // No share image: the legacy image_url column is not an approved product
    // photo, and approved media is served through short-lived signed URLs.

    const title = `${name} — صيدلية المصلي`
    return {
      meta: [
        { title },
        { name: 'description', content: description.slice(0, 158) },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description.slice(0, 158) },
        { property: 'og:type', content: 'product' },
        { property: 'og:url', content: url },
        { name: 'twitter:card', content: 'summary' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description.slice(0, 158) },
      ],
      links: [{ rel: 'canonical', href: url }],
      scripts: [
        {
          type: 'application/ld+json',
          children: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Product',
            name,
            description: description.slice(0, 300),
            ...(product.brand ? { brand: { '@type': 'Brand', name: product.brand } } : {}),
            // The regulatory reference price is not a confirmed selling offer.
            // Do not emit price/availability Offer schema until checkout has a real quote.
          }),
        },
      ],
    }
  },

  component: ProductDetailPage,
  errorComponent: ({ reset }) => <ProductRouteLoadError reset={reset} />,
  notFoundComponent: () => (
    <div className="p-8 text-center">
      المنتج غير موجود.{' '}
      <Link to="/shop" search={{ page: 1 }} className="text-primary underline">
        العودة للمتجر
      </Link>
    </div>
  ),
})

function ProductLoadError({ retry }: { retry: () => void }) {
  return (
    <div className="mx-auto max-w-lg space-y-4 p-8 pt-24 text-center" dir="rtl" role="alert">
      <h1 className="text-lg font-semibold">تعذّر تحميل بيانات الصنف مؤقتًا</h1>
      <p>تحقق من الاتصال وأعد المحاولة. لا يعني ذلك أن الصنف غير موجود.</p>
      <button type="button" onClick={retry} className="rounded-lg bg-primary px-4 py-3 text-primary-foreground">
        إعادة المحاولة
      </button>
      <Link to="/shop" search={{ page: 1 }} className="block text-primary underline">
        العودة للمتجر
      </Link>
    </div>
  )
}

function ProductRouteLoadError({ reset }: { reset: () => void }) {
  const router = useRouter()
  return <ProductLoadError retry={() => { reset(); void router.invalidate() }} />
}

function ProductDetailPage() {
  const initial = Route.useLoaderData()
  const { productId } = Route.useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { isAuthenticated, isLoading: authLoading } = useAuth()

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['storefront', 'product', productId],
    queryFn: () => getProduct({ data: { id: productId } }),
    initialData: initial.detail,
  })
  const { data: images = [] } = useQuery({
    queryKey: ['storefront', 'product', productId, 'images'],
    queryFn: () => listProductImageUrls({ data: { productId } }),
    staleTime: 5 * 60_000,
    refetchInterval: PRODUCT_IMAGE_REFRESH_MS,
  })

  const addFn = useServerFn(addToCart)
  const addMut = useMutation({
    mutationFn: () => addFn({ data: { productId, quantity: 1 } }),
    onSuccess: () => {
      toast.success('أُضيف إلى السلة')
      void qc.invalidateQueries({ queryKey: ['cart'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  if (isError) return <ProductLoadError retry={() => { void refetch() }} />
  if (isLoading) return <div className="p-8 pt-24 text-center">جاري التحميل…</div>
  if (!data) {
    return (
      <div className="p-8 pt-24 text-center">
        المنتج غير موجود.{' '}
        <Link to="/shop" search={{ page: 1 }} className="text-primary underline">
          العودة للمتجر
        </Link>
      </div>
    )
  }

  const { product } = data
  const hero = images[0]?.url

  return (
    <div className="min-h-screen bg-background" dir="rtl">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 pt-24 sm:px-6 lg:px-8">
        <Link
          to="/shop"
          search={{ page: 1 }}
          className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-primary"
        >
          <ArrowRight className="h-4 w-4" /> العودة للمتجر
        </Link>

        <div className="grid grid-cols-1 gap-8 rounded-3xl border border-gray-200 bg-white p-6 shadow-sm lg:grid-cols-2">
          <div className="space-y-3">
            <ProductImage
              product={{ id: product.id, primary_image_url: hero ?? null }}
              alt={images[0]?.alt ?? product.name_ar}
              rounded="rounded-2xl"
              className="aspect-square w-full"
              sizes="(max-width: 1024px) 90vw, 520px"
              priority
              approvedOnly
            />
            {images.length > 1 && (
              <div className="grid grid-cols-4 gap-2">
                {images.slice(0, 8).map((img, i) => (
                  <div
                    key={i}
                    className="flex aspect-square items-center justify-center rounded-xl bg-gray-50"
                  >
                    <img
                      src={img.url}
                      alt={img.alt ?? ''}
                      className="h-full w-full rounded-xl object-contain"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{product.name_ar}</h1>
              {product.name_en && (
                <p className="text-sm text-gray-500">{product.name_en}</p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {product.brand && (
                <span className="rounded-full bg-primary/10 px-3 py-1 text-xs text-primary">
                  {product.brand}
                </span>
              )}
              {product.dosage_form && (
                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-700">
                  {product.dosage_form}
                </span>
              )}
              {product.strength && (
                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-700">
                  {product.strength}
                </span>
              )}
              {product.manufacturer && (
                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-700">
                  {product.manufacturer}
                </span>
              )}
            </div>

            <ProductAiGuide
              key={productId}
              productId={productId}
              canMatch={
                (Array.isArray(product.active_ingredients)
                  ? product.active_ingredients.length > 0
                  : typeof product.active_ingredients === 'string' && product.active_ingredients.trim().length > 0)
                && Boolean(product.strength && product.dosage_form && product.manufacturer)
              }
              showReviewNotice={product.requires_prescription === true}
            />

            <div className="rounded-2xl bg-primary/5 p-4">
              <p className="text-sm font-bold text-primary">اسأل عن السعر والتوفر</p>
              <p className="mt-2 text-xs leading-5 text-gray-600">يُؤكَّد سعر البيع الفعلي وتوفر الصنف مع الصيدلية عند مراجعة الطلب.</p>
            </div>

            {product.requires_prescription !== false ? (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                <p>
                  هذا المنتج يتطلب <b>وصفة طبية</b>. يرجى التواصل مع الصيدلي أو رفع
                  الوصفة قبل الطلب — لا يمكن إضافته للسلة مباشرة.
                </p>
                <ProductInquiryLink productName={product.name_ar ?? product.name_en ?? 'المنتج'} />
              </div>
            ) : !isAuthenticated ? (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => {
                    if (addGuestLine(product)) toast.success('أُضيف إلى قائمة تأكيد السعر والتوفر')
                    else toast.error('تعذّرت الإضافة. تحقق من حدود القائمة.')
                  }}
                  className="block w-full rounded-2xl bg-primary py-3 text-center text-sm font-semibold text-primary-foreground disabled:opacity-50"
                >
                  أضف لقائمة تأكيد السعر والتوفر
                </button>
                <Link to="/cart" className="block text-sm font-semibold text-primary underline">عرض سلة الزائر</Link>
              </div>
            ) : (
              <div className="flex gap-3">
                <button
                  onClick={() => addMut.mutate()}
                  disabled={addMut.isPending}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-primary py-3 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:opacity-50"
                >
                  <ShoppingCart className="h-4 w-4" />
                  {addMut.isPending ? 'جارٍ الإضافة…' : 'أضف إلى السلة'}
                </button>
                <button
                  onClick={async () => {
                    await addMut.mutateAsync()
                    void navigate({ to: '/checkout' })
                  }}
                  disabled={addMut.isPending}
                  className="rounded-2xl border border-primary/40 bg-white px-4 py-3 text-sm font-semibold text-primary hover:bg-primary/5 disabled:opacity-50"
                >
                  تابع لمراجعة الطلب
                </button>
              </div>
            )}

            {product.description_ar && (
              <div className="rounded-2xl bg-gray-50 p-4">
                <h2 className="mb-2 text-sm font-semibold text-gray-900">الوصف</h2>
                <p className="whitespace-pre-line text-sm leading-6 text-gray-700">
                  {product.description_ar}
                </p>
              </div>
            )}

            <PharmacologyPanel
              product={product}
              displayName={product.name_ar ?? product.name_en ?? 'المنتج'}
            />


            <div className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-3">
              <Policy icon={Truck} title="موعد التوصيل" desc="يُؤكد حسب المنطقة والتوفر" />
              <Policy icon={ShieldCheck} title="مراجعة صيدلية" desc="تحقق من الصنف والعبوة" />
              <Policy icon={RotateCcw} title="سياسة إرجاع" desc="خلال 24 ساعة إذا تلف الصنف" />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Policy({
  icon: Icon,
  title,
  desc,
}: {
  icon: typeof Truck
  title: string
  desc: string
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-gray-900">{title}</p>
        <p className="truncate text-[11px] text-gray-500">{desc}</p>
      </div>
    </div>
  )
}
