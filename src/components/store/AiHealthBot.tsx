import { motion } from 'framer-motion'
import { X, Stethoscope } from 'lucide-react'
import { PHARMACY } from '@/shared/branding'

/** Guest-facing held health assistant: no health data input, provider call or telemetry. */
export function AiHealthBot({ onClose }: { onClose: () => void }) {
  return (
    <motion.div
      dir="rtl"
      role="dialog"
      aria-label="المساعد الصحي الذكي"
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 24 }}
      className="glass-card safe-area-bottom fixed bottom-24 left-4 z-50 flex h-[65vh] max-h-[540px] w-[92vw] max-w-sm flex-col overflow-hidden rounded-3xl border border-white/40 shadow-2xl sm:bottom-24"
    >
      <header className="flex items-center justify-between gap-2 border-b border-white/30 bg-primary/10 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <Stethoscope className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-bold text-foreground">المساعد الصحي الذكي</p>
            <p className="text-[11px] text-muted-foreground">متوقف مؤقتًا</p>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded-xl p-1.5 text-muted-foreground hover:bg-black/5">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" role="status">
        <p className="rounded-2xl bg-white/70 p-3 text-sm leading-6 text-foreground">
          أهلًا بك في {PHARMACY.nameAr}. خدمة الرد الآلي متوقفة مؤقتًا.
          للاستفسار الدوائي تواصل مع فريق الصيدلية مباشرة.
        </p>
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950">
          هذه ليست خدمة طوارئ. في الحالات الطارئة اطلب المساعدة الطبية العاجلة ولا تنتظر رد الصيدلية.
        </p>
        <p className="text-sm text-muted-foreground">لا تشارك بياناتك الصحية الخاصة عبر رابط التواصل قبل معرفة كيفية التعامل معها.</p>
        <a href={PHARMACY.whatsappUrl} target="_blank" rel="noopener noreferrer" className="block rounded-xl bg-primary px-4 py-3 text-center text-sm font-semibold text-white">
          فتح واتساب الصيدلية
        </a>
        <p className="text-center text-xs text-muted-foreground" dir="ltr">{PHARMACY.phone}</p>
      </div>
    </motion.div>
  )
}
