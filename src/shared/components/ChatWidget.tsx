import { motion } from 'framer-motion'
import { Bot, X } from 'lucide-react'
import { PHARMACY } from '@/shared/branding'

/** Guest-facing held chat: no input, microphone, session lookup or provider call. */
export function ChatWidget({ onClose }: { onClose: () => void }) {
  return (
    <motion.div
      dir="rtl"
      role="dialog"
      aria-label="مساعد الصيدلية"
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 24, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 260, damping: 24 }}
      className="glass-card safe-area-bottom fixed bottom-6 left-4 z-50 flex h-[520px] w-[90vw] max-w-sm flex-col"
    >
      <header className="flex items-center justify-between gap-2 bg-primary/95 px-4 py-3 text-white backdrop-blur-xl">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20">
            <Bot className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">مساعد {PHARMACY.nameAr}</p>
            <p className="text-[10px] opacity-80">الرد الآلي متوقف مؤقتًا</p>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="إغلاق" className="press-scale shrink-0 rounded-full p-1 hover:bg-white/10">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto bg-white/40 p-4" role="status">
        <p className="rounded-2xl border border-white/60 bg-white/85 p-3 text-sm leading-6 text-gray-800">
          أهلًا بك في {PHARMACY.nameAr}. خدمة الرد الآلي متوقفة مؤقتًا.
          للاستفسار عن الأصناف والخدمات تواصل مع فريق الصيدلية مباشرة.
        </p>
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950">
          هذه ليست خدمة طوارئ. في الحالات الطارئة اطلب المساعدة الطبية العاجلة.
        </p>
        <p className="text-sm text-muted-foreground">لا تشارك بياناتك الصحية الخاصة قبل معرفة كيفية التعامل معها.</p>
        <a href={PHARMACY.whatsappUrl} target="_blank" rel="noopener noreferrer" className="block rounded-xl bg-primary px-4 py-3 text-center text-sm font-semibold text-white">
          فتح واتساب الصيدلية
        </a>
        <p className="text-center text-xs text-muted-foreground" dir="ltr">{PHARMACY.phone}</p>
      </div>
    </motion.div>
  )
}
