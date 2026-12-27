import { Link } from '@tanstack/react-router'
import { useQueries } from '@tanstack/react-query'
import { ShoppingCart, Minus, Plus, Trash2 } from 'lucide-react'
import { allowsDirectProductInquiryCart } from '@/lib/public-product-presentation'
import { getProduct } from '@/lib/catalog.functions'
import { changeGuestLine, clearGuestLines } from '@/lib/guest-cart-store'
import { useGuestCart } from '@/lib/use-guest-cart'
import { GUEST_INQUIRY_CONTACT, guestInquiryUrl } from '@/lib/guest-inquiry'

const counterClass = 'rounded-lg border px-3 py-2 disabled:opacity-40'

export function GuestQuoteCart({ signedIn = false }: { signedIn?: boolean }) {
  const list = useGuestCart()
  const products = useQueries({
    queries: list.map(({ productId }) => ({
      queryKey: ['storefront', 'product', productId] as const,
      queryFn: () => getProduct({ data: { id: productId } }),
      staleTime: 0,
      retry: false,
    })),
  })
  const verified =
    list.length > 0 &&
    products.every(
      (p) => p.isSuccess && allowsDirectProductInquiryCart(p.data?.product?.requires_prescription, p.data?.product?.id),
    )
  const contact = guestInquiryUrl(
    verified ? products.map((p) => p.data?.product?.name_ar) : [],
  )

  return (
    <section
      className="mx-auto max-w-3xl space-y-4 px-4 pb-24 pt-24 sm:px-6"
      dir="rtl"
    >
      <div className="flex items-center gap-2">
        <ShoppingCart aria-hidden="true" className="h-5 w-5 text-primary" />
        <h1 className="text-2xl font-bold">سلة الزائر</h1>
      </div>
      <p className="text-sm leading-6 text-muted-foreground">
        أضف الأصناف لمراجعة السعر والتوفر قبل الطلب. لا يلزم حساب، ولا تحجز هذه
        القائمة أي مخزون.
      </p>
      {signedIn && (
        <p className="text-sm text-muted-foreground">
          قائمة الزائر منفصلة عن سلة الحساب؛ لا تُنقل تلقائيًا.
        </p>
      )}
      {list.length === 0 ? (
        <div className="rounded-xl border p-4">
          <p className="mb-3">لا توجد أصناف في قائمة التأكيد حاليًا.</p>
          <Link
            to="/shop"
            search={{ page: 1 }}
            className="font-semibold text-primary underline"
          >
            تصفّح المتجر
          </Link>
        </div>
      ) : (
        <>
          <ul className="space-y-2">
            {list.map(({ productId, quantity }, i) => {
              const state = products[i]
              const product = state.data?.product
              const unavailable =
                state.isSuccess &&
                (!product || !allowsDirectProductInquiryCart(product.requires_prescription, product.id))
              const name = product?.name_ar ?? 'صنف من الكتالوج'
              return (
                <li key={productId} className="rounded-xl border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      {state.isPending ? 'جارٍ التحقق من الصنف…' : name}
                    </span>
                    <button
                      type="button"
                      aria-label={'حذف ' + name}
                      className={counterClass}
                      onClick={() => changeGuestLine(productId, 0)}
                    >
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </div>
                  {unavailable && (
                    <p className="text-sm text-amber-800">
                      هذا الصنف غير صالح لطلب التأكيد من سلة الزائر. أزله
                      للمتابعة.
                    </p>
                  )}
                  {state.isError && (
                    <button
                      type="button"
                      onClick={() => void state.refetch()}
                      className="text-sm underline"
                    >
                      تعذّر جلب الصنف؛ أعد المحاولة
                    </button>
                  )}
                  {!unavailable && (
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        className={counterClass}
                        aria-label={'تقليل كمية ' + name}
                        disabled={quantity <= 1}
                        onClick={() => changeGuestLine(productId, quantity - 1)}
                      >
                        <Minus aria-hidden="true" className="h-4 w-4" />
                      </button>
                      <span aria-live="polite">{quantity}</span>
                      <button
                        type="button"
                        className={counterClass}
                        aria-label={'زيادة كمية ' + name}
                        disabled={quantity >= 99}
                        onClick={() => changeGuestLine(productId, quantity + 1)}
                      >
                        <Plus aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          <div className="space-y-2 rounded-xl border p-4">
            <h2 className="text-sm font-semibold">استفسار الزائر عبر واتساب</h2>
            <p className="text-sm text-muted-foreground">
              الصيدلية تؤكد سعر البيع والتوفر ورسوم التوصيل في المحادثة قبل اعتماد أي
              طلب. اسألي عن التوفر؛ لا نعرض توفرًا غير مؤكد.
            </p>
            {verified ? (
              <a
                href={contact}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                اسأل الصيدلية عن التوفر عبر واتساب
              </a>
            ) : (
              <p className="text-sm">راجع الأصناف قبل فتح طلب التأكيد.</p>
            )}
            <p className="text-xs text-muted-foreground">
              يفتح الزر {GUEST_INQUIRY_CONTACT.labelAr} بمسودة تحتوي أسماء
              الأصناف فقط. لا تُرسل الرسالة تلقائيًا ولا يُنشأ طلب. لا يوجد حاليًا
              رقم مؤكد لكل فرع، لذلك لا نحدد فرعًا. لا تضع بيانات الوصفة أو الهاتف
              أو العنوان في المسودة.
            </p>
          </div>
          <button
            type="button"
            onClick={clearGuestLines}
            className="text-sm underline"
          >
            مسح قائمة الزائر
          </button>
        </>
      )}
      {!signedIn && (
        <Link
          to="/auth"
          search={{ redirect: '/cart' }}
          className="block text-sm text-primary underline"
        >
          تسجيل الدخول اختياري لمتابعة حسابك وطلباتك السابقة
        </Link>
      )}
    </section>
  )
}
