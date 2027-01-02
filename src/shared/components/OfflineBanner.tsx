import { useEffect, useState } from 'react'
import { WifiOff, RefreshCw } from 'lucide-react'
import { useOnlineStatus } from '@/shared/hooks/useOnlineStatus'
import { subscribeToQueue } from '@/lib/offline/cart-queue'

/**
 * Non-intrusive connectivity banner. Reports connection and pending cart
 * updates only; it does not initiate or verify replay or order submission.
 */
export function OfflineBanner() {
  const { online, mounted } = useOnlineStatus()
  const [pending, setPending] = useState(0)
  const [showPendingNotice, setShowPendingNotice] = useState(false)

  useEffect(() => subscribeToQueue((entries) => setPending(entries.length)), [])

  useEffect(() => {
    if (!mounted || !online || pending === 0) {
      setShowPendingNotice(false)
      return
    }
    setShowPendingNotice(true)
    const t = setTimeout(() => setShowPendingNotice(false), 4000)
    return () => clearTimeout(t)
  }, [online, mounted, pending])

  if (!mounted) return null

  if (online) {
    if (!showPendingNotice || pending === 0) return null
    return (
      <div
        role="status"
        dir="rtl"
        className="pointer-events-none fixed inset-x-0 top-16 z-[100] flex items-center justify-center gap-2 bg-emerald-600 px-4 py-2 text-center text-xs font-medium text-white shadow-md sm:text-sm"
      >
        <RefreshCw className="h-4 w-4 shrink-0" />
        <span>الاتصال متاح — توجد تعديلات سلة معلّقة؛ تحقق منها وأعد المحاولة عند الحاجة. لا يعني ذلك إرسال الطلب.</span>
      </div>
    )
  }

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-16 z-[100] flex items-center justify-center gap-2 bg-amber-500 px-4 py-2 text-center text-xs font-medium text-white shadow-md sm:text-sm"
      dir="rtl"
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>
        لا يوجد اتصال بالإنترنت — قد تبقى بعض الصفحات المحفوظة متاحة للتصفح.
        {pending > 0 ? ` يمكن محاولة تحديث السلة عند عودة الاتصال، ولا يعني ذلك إرسال الطلب. (${pending} عملية معلّقة)` : ''}
      </span>
    </div>
  )
}
