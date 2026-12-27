import * as Dialog from '@radix-ui/react-dialog'
import { ShieldCheck, X } from 'lucide-react'

/**
 * A useful, guest-accessible handoff without accepting sensitive files or data.
 * Re-enable intake only after the protected staff workflow and data egress
 * policy are independently verified.
 */
export function PrescriptionPrivacyNotice({
  open,
  onClose,
  title,
}: {
  open: boolean
  onClose: () => void
  title: string
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-sm" />
        <Dialog.Content
          dir="rtl"
          className="fixed inset-x-3 bottom-3 z-[71] mx-auto max-h-[90dvh] max-w-lg overflow-y-auto rounded-3xl border border-border bg-background p-5 shadow-2xl sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2"
        >
          <div className="flex items-start justify-between gap-3">
            <Dialog.Title className="flex items-center gap-2 text-lg font-black text-foreground">
              <ShieldCheck aria-hidden="true" className="h-5 w-5 text-primary" /> {title}
            </Dialog.Title>
            <Dialog.Close aria-label="إغلاق" className="rounded-xl p-2 text-muted-foreground hover:bg-muted">
              <X aria-hidden="true" className="h-4 w-4" />
            </Dialog.Close>
          </div>
          <Dialog.Description className="mt-3 text-sm leading-7 text-foreground">
            قراءة الصور ورفع الوصفات والتحاليل من المتجر غير متاحين حاليًا لحماية خصوصيتك.
            يمكنك التواصل مع الصيدلي لمعرفة طريقة تسليم الوصفة ومراجعتها بأمان.
          </Dialog.Description>
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-900">
            لا ترسل صور الوصفات أو التحاليل أو رقم التأمين أو بيانات المريض عبر روابط عامة.
            لا تستخدم قراءة آلية لتحديد علاج أو جرعة دون مراجعة الصيدلي.
          </p>
          <a
            href="/contact#contact-options"
            className="mt-5 flex w-full justify-center rounded-2xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground"
          >
            طرق التواصل مع الصيدلية
          </a>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
