import * as Dialog from '@radix-ui/react-dialog'
import { Clock, MessageCircle, X } from 'lucide-react'
import { PHARMACY } from '@/shared/branding'

/**
 * Guest availability inquiry, not an emergency response or dispatch service.
 * The external link contains only a generic draft, never customer information.
 */
export function EmergencyOrderModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const draft = 'مرحبًا، أود الاستفسار عن توفر دواء بشكل عاجل.'

  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-sm" />
        <Dialog.Content
          dir="rtl"
          className="glass-card fixed inset-x-3 bottom-3 z-[71] mx-auto max-h-[calc(100dvh-1.5rem)] w-auto max-w-md overflow-y-auto overscroll-contain rounded-3xl border border-amber-200/60 p-5 shadow-2xl sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2"
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
                <Clock className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <Dialog.Title className="text-lg font-black text-foreground">استفسار دواء عاجل</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                  للاستفسار عن توفر دواء. ليست خدمة طوارئ ولا نضمن وقت الرد أو توفر الدواء.
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <button type="button" aria-label="إغلاق" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-black/5">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div className="space-y-3">
            <p className="rounded-2xl border border-red-300 bg-red-50 p-3 text-sm font-bold text-red-900 dark:bg-red-950/60 dark:text-red-100">
              في الحالات الطبية الطارئة أو المهددة للحياة، اتصل بالإسعاف أو توجّه فورًا إلى أقرب قسم طوارئ. لا تنتظر رد الصيدلية.
            </p>
            <p className="text-sm text-foreground">
              يمكنك فتح مسودة عامة في واتساب وإضافة اسم الدواء هناك إن أردت. لا نطلب رقم هاتفك أو موقعك أو معلوماتك الصحية هنا. تجنّب مشاركة بيانات المريض الحساسة.
            </p>
            <p className="rounded-xl bg-muted/60 p-3 text-sm text-foreground">{draft}</p>
            <p className="text-sm text-muted-foreground">
              لن تُرسل الرسالة إلا إذا ضغطت إرسال داخل واتساب. فتح المسودة لا يؤكد استلام الطلب.
            </p>
            <a
              href={`${PHARMACY.whatsappUrl}?text=${encodeURIComponent(draft)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="press-scale flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-6 py-3 text-sm font-black text-white shadow-lg"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" /> فتح مسودة واتساب
            </a>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export default EmergencyOrderModal
