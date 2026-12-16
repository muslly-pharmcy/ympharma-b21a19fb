import { useId, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { BookOpen, Loader2, RefreshCw } from 'lucide-react'
import { getProductAiGuide } from '@/lib/ai/gemini-product-descriptions.functions'

const TOPICS = [
  { key: 'indications', label: 'ما هذا الدواء؟' },
  { key: 'dosage', label: 'الجرعة وطريقة الاستعمال' },
  { key: 'interactions', label: 'التداخلات الدوائية' },
  { key: 'precautions', label: 'التحذيرات والاحتياطات' },
  { key: 'ingredients', label: 'المكوّنات' },
] as const

type Topic = typeof TOPICS[number]['key']

interface Props {
  productId: string
  canMatch: boolean
  showReviewNotice: boolean
}

export function ProductAiGuide({ productId, canMatch, showReviewNotice }: Props) {
  const region = useId()
  const [topic, setTopic] = useState<Topic>('indications')
  const fn = useServerFn(getProductAiGuide)
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['storefront', 'product', productId, 'reviewed-medication-guide'],
    queryFn: () => fn({ data: { productId } }),
    enabled: canMatch,
    staleTime: 10 * 60_000,
  })

  const items = data?.[topic] ?? []
  const emptyText = topic === 'interactions'
    ? 'عدم عرض تداخلات هنا لا يعني عدم وجودها. اعرض قائمة أدويتك على الصيدلي.'
    : 'لا توجد معلومات مراجعة لهذا السؤال في دليل الصنف. اسأل الصيدلي قبل الاستعمال.'

  return (
    <section dir="rtl" aria-labelledby={region + '-heading'} className="space-y-3 rounded-2xl border border-primary/15 bg-primary/5 p-4">
      <header className="space-y-1">
        <h2 id={region + '-heading'} className="flex items-center gap-2 text-base font-bold text-primary">
          <BookOpen className="h-5 w-5" aria-hidden="true" /> دليل الدواء لهذا الصنف
        </h2>
        <p className="text-xs leading-6 text-muted-foreground">اختر ما تريد شرحه. يعرض المساعد معلومات من النشرة المطابقة بعد مراجعة الصيدلي، ولا يحدد جرعة شخصية.</p>
      </header>
      <div className="flex flex-wrap gap-2" role="group" aria-label="اختر موضوع الشرح">
        {TOPICS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={topic === key}
            aria-controls={region + '-answer'}
            onClick={() => setTopic(key)}
            className={`min-h-11 rounded-xl border px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${topic === key ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div id={region + '-answer'} aria-live="polite" className="space-y-2 rounded-xl border border-border bg-background p-3 text-sm leading-7">
        {!canMatch ? (
          <p>لم تكتمل بيانات مطابقة نشرة هذا الصنف، أو أنه ليس مستحضرًا دوائيًا. لا نعرض جرعات أو تداخلات غير موثقة.</p>
        ) : isLoading ? (
          <p role="status" className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> أتحقق من الدليل المراجع…</p>
        ) : isError ? (
          <>
            <p>تعذّر فتح الدليل الآن. لا يعني ذلك عدم وجود نشرة أو تداخلات.</p>
            <button type="button" disabled={isFetching} onClick={() => void refetch()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-3 font-semibold text-primary disabled:opacity-50">
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> إعادة المحاولة
            </button>
          </>
        ) : !data ? (
          <p>لا توجد نشرة مطابقة راجعها الصيدلي لهذا الصنف بعد. لا نعرض جرعات أو تداخلات غير موثقة.</p>
        ) : (
          <>
            {topic === 'indications' && <p>{data.summary}</p>}
            {items.length > 0 ? (
              <ul className="list-disc space-y-1 ps-5">{items.map((item, i) => <li key={i}>{item}</li>)}</ul>
            ) : topic !== 'indications' ? <p>{emptyText}</p> : null}
            <p className="text-xs text-muted-foreground">
              آخر مراجعة: <time dateTime={data.reviewedOn} dir="ltr">{data.reviewedOn}</time>.{' '}
              <a href={data.sourceUrl} className="font-semibold text-primary underline" target="_blank" rel="noopener noreferrer">نشرة الاستخدام</a>
            </p>
            {data.compendialReference && (
              <p className="text-xs text-muted-foreground">
                مرجع المواصفات فقط:{' '}
                <a href={data.compendialReference.url} className="font-semibold text-primary underline" target="_blank" rel="noopener noreferrer">
                  {data.compendialReference.monograph} ({data.compendialReference.edition})
                </a>
              </p>
            )}
          </>
        )}
      </div>
      {showReviewNotice && !data && <p className="text-xs leading-6 text-muted-foreground">راجع الصيدلي قبل استعمال هذا الدواء.</p>}
      <Link to="/contact" className="inline-flex min-h-11 items-center font-semibold text-primary underline">تواصل مع الصيدلي</Link>
    </section>
  )
}
