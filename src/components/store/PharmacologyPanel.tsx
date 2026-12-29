import { MessageCircle, Repeat2 } from 'lucide-react'
import { PHARMACY } from '@/shared/branding'

interface PharmacologyPanelProps {
  /** Public catalogue name for an inquiry; never a clinical identity. */
  displayName: string
  /** Use only inventory-confirmed availability; undefined means unverified. */
  availability?: 'available' | 'unavailable'
}

function wa(text: string) {
  return `${PHARMACY.whatsappUrl}?text=${encodeURIComponent(text)}`
}

/**
 * Neutral product inquiry only. ProductAiGuide is the sole reviewed clinical
 * reference panel; catalogue name/ingredient metadata cannot establish the
 * identity, indications, precautions, timing, or equivalence of this pack.
 */
export function PharmacologyPanel({ displayName, availability }: PharmacologyPanelProps) {
  const isConfirmedUnavailable = availability === "unavailable"

  return (
    <section dir="rtl" className="space-y-3">
      <div
        className={`rounded-2xl border p-4 ${
          !isConfirmedUnavailable
            ? 'border-gray-200 bg-white dark:border-white/10 dark:bg-slate-900/40'
            : 'border-amber-300 bg-amber-50 dark:border-amber-500/30'
        }`}
      >
        <p className="mb-2 text-sm font-bold text-foreground">
          {isConfirmedUnavailable ? 'الصنف غير متوفر حالياً' : availability === 'available' ? 'تحتاج كمية خاصة؟' : 'يرجى تأكيد توفر الصنف قبل الطلب'}
        </p>
        <p className="mb-3 text-[12px] text-muted-foreground">
          تواصل مع صيدلية المصلي للاستفسار عن الصنف أو طلب توفيره. الصيدلي يراجع العبوة والخيارات دون افتراض تطابقها.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <a
            href={wa(`مرحباً، أرغب في طلب توفير خاص للصنف: ${displayName}`)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-bold text-white shadow-sm"
          >
            <MessageCircle aria-hidden="true" className="h-4 w-4" /> طلب توفير خاص
          </a>
          <a
            href={wa(`مرحباً، أود الاستفسار من الصيدلي عن الخيارات المتاحة للصنف: ${displayName}`)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 rounded-xl border border-primary/40 bg-white px-4 py-2.5 text-sm font-bold text-primary dark:bg-slate-900/60"
          >
            <Repeat2 aria-hidden="true" className="h-4 w-4" /> اسأل الصيدلي عن الخيارات
          </a>
        </div>
      </div>
    </section>
  )
}

export default PharmacologyPanel
