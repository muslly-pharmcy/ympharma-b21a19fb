import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { MessageCircle, ShoppingBag } from 'lucide-react'
import { listCart } from '@/lib/cart.functions'
import { guestInquiryUrl } from '@/lib/guest-inquiry'

export const Route = createFileRoute('/_authenticated/checkout')({
  head: () => ({
    meta: [
      { title: 'تأكيد السعر والتوفر — صيدلية المصلي' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: CheckoutPage,
})

function CheckoutPage() {
  const { data: cart = [], isLoading, isError } = useQuery({
    queryKey: ['cart', 'items'],
    queryFn: () => listCart(),
  })
  const products = cart.map((row) => row.product?.name_ar ?? '').filter(Boolean)
  const inquiry = guestInquiryUrl(products)

  return (
    <main dir="rtl" className="mx-auto max-w-2xl space-y-4 px-4 py-8">
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <ShoppingBag className="h-6 w-6 text-primary" aria-hidden="true" /> تأكيد السعر والتوفر
        </h1>
        <p className="leading-7 text-muted-foreground">
          الأسعار تُؤكّد من الصيدلية قبل الشراء. لن يُنشأ طلب بيع أو يُخصم من المخزون من هذه الصفحة.
        </p>
      </header>
      {isLoading && <p role="status">جارٍ تحميل الأصناف…</p>}
      {isError && <p role="alert">تعذّر قراءة السلة. أعد المحاولة أو تواصل مع الصيدلية.</p>}
      {!isLoading && !isError && (products.length > 0 ? (
        <ul className="list-disc space-y-2 rounded-2xl border border-border bg-card p-4 ps-8">
          {cart.filter((row) => row.product?.name_ar).map((row) => (
            <li key={row.id}>{row.product?.name_ar} <span className="text-muted-foreground">×{row.quantity}</span></li>
          ))}
        </ul>
      ) : <p>لا توجد أصناف في قائمة الاستفسار.</p>)}
      <div className="flex flex-wrap gap-4">
        {!isLoading && !isError && products.length > 0 && (
          <a href={inquiry} target="_blank" rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 font-semibold text-primary-foreground">
            <MessageCircle className="h-4 w-4" aria-hidden="true" /> اسأل عن السعر والتوفر
          </a>
        )}
        <Link to="/cart" className="inline-flex min-h-11 items-center font-semibold text-primary underline">العودة إلى السلة</Link>
      </div>
      <p className="text-xs text-muted-foreground">يفتح واتساب مسودة بأسماء الأصناف فقط؛ لا تُرسل الرسالة تلقائيًا.</p>
    </main>
  )
}
