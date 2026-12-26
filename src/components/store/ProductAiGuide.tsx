import { useId, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { BookOpen, Loader2, RefreshCw } from 'lucide-react'
import { getProductAiGuide } from '@/lib/ai/gemini-product-descriptions.functions'
import { PRODUCT_GUIDE_ANCHOR } from '@/lib/ai/product-guide-anchor'

import { guideSafetyReview } from '@/lib/ai/product-guide-safety-review'

const TOPICS = [
  { key: 'overview', label: 'ملخّص الصنف' },
  { key: 'ingredients', label: 'المادة الفعالة' },
  { key: 'indications', label: 'الاستخدامات' },
  { key: 'interactions', label: 'التداخلات الدوائية' },
  { key: 'dosage', label: 'الجرعة وطريقة الاستعمال' },
  { key: 'precautions', label: 'التحذيرات والاحتياطات' },
] as const

type Topic = typeof TOPICS[number]['key']

interface Props {
  productId: string
  canMatch: boolean
  showReviewNotice: boolean
}

export function ProductAiGuide({ productId, canMatch, showReviewNotice }: Props) {
  const region = useId()
  const safetyReview = guideSafetyReview(productId)
  const medicalCandidate = canMatch || Boolean(safetyReview)
  const [topic, setTopic] = useState<Topic>('overview')
  const fn = useServerFn(getProductAiGuide)
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['storefront', 'product', productId, 'reviewed-medication-guide'],
    queryFn: () => fn({ data: { productId } }),
    enabled: canMatch && !safetyReview,
    staleTime: 10 * 60_000,
  })

  const items = topic === 'overview' ? [] : data?.[topic] ?? []
  const emptyText = topic === 'interactions'
    ? 'عدم عرض تداخلات هنا لا يعني عدم وجودها. اعرض قائمة أدويتك على الصيدلي.'
    : 'لا توجد معلومات مراجعة لهذا السؤال في دليل الصنف. اسأل الصيدلي قبل الاستعمال.'

  return (
    <section id={PRODUCT_GUIDE_ANCHOR} tabIndex={-1} dir="rtl" aria-labelledby={region + '-heading'} className="scroll-mt-24 space-y-3 rounded-2xl border border-primary/15 bg-primary/5 p-4">
      <header className="space-y-1">
        <h2 id={region + '-heading'} className="flex items-center gap-2 text-base font-bold text-primary">
          <BookOpen className="h-5 w-5" aria-hidden="true" /> {medicalCandidate ? 'دليل الدواء لهذا الصنف' : 'معلومات الصنف'}
        </h2>
        <p className="text-xs leading-6 text-muted-foreground">{medicalCandidate ? 'المادة الفعالة والاستخدامات والتداخلات عند توفر نشرة مطابقة راجعها الصيدلي؛ ليس توصية علاجية شخصية.' : 'يؤكد الصيدلي نوع المنتج وبيانات العبوة وطريقة الاستخدام المناسبة.'}</p>
      </header>
      {data && canMatch && !safetyReview && <div className="flex flex-wrap gap-2" role="group" aria-label="اختر موضوع الشرح">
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
      </div>}
      <div id={region + '-answer'} aria-live="polite" className="space-y-2 rounded-xl border border-border bg-background p-3 text-sm leading-7">
        {safetyReview ? (
          <div role="status" className="space-y-2">
            <p className="font-semibold">العبوة تحتاج تحققًا من الصيدلي</p>
            <p>{safetyReview.message}</p>
            <a href={safetyReview.noticeUrl} className="font-semibold text-primary underline" target="_blank" rel="noopener noreferrer">تعميم هيئة الأدوية اليمنية</a>
          </div>
        ) : !canMatch ? (
          <p>{showReviewNotice ? 'لم تُتحقق بيانات العبوة ونوع الصنف بعد؛ تواصل مع الصيدلي لتأكيدها. لا نعرض جرعات أو تداخلات غير موثقة.' : 'لم تُتحقق بيانات العبوة لهذا الصنف بعد؛ اسأل الصيدلي عن المنتج.'}</p>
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
            {topic === 'overview' ? (
              <>
                <p>{data.summary}</p>
                <dl className="space-y-3">
                  <div>
                    <dt className="font-bold text-foreground">المادة الفعالة</dt>
                    <dd><bdi>{data.activeIngredient}</bdi></dd>
                  </div>
                  <div>
                    <dt className="font-bold text-foreground">الاستخدامات</dt>
                    <dd><GuideList items={data.indications} emptyText="لم تُضف استخدامات مراجعة لهذا الصنف بعد." /></dd>
                  </div>
                  <div>
                    <dt className="font-bold text-foreground">التداخلات الدوائية</dt>
                    <dd><GuideList items={data.interactions} emptyText="عدم عرض تداخلات هنا لا يعني عدم وجودها. اعرض قائمة أدويتك على الصيدلي." /></dd>
                  </div>
                </dl>
              </>
            ) : (
              <>
                {topic === 'ingredients' && <p><bdi>{data.activeIngredient}</bdi></p>}
                {topic !== 'ingredients' || items.length > 0 ? <GuideList items={items} emptyText={emptyText} /> : null}
              </>
            )}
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
      {showReviewNotice && !data && !safetyReview && <p className="text-xs leading-6 text-muted-foreground">راجع الصيدلي قبل استعمال هذا الدواء.</p>}
      <Link to="/contact" className="inline-flex min-h-11 items-center font-semibold text-primary underline">تواصل مع الصيدلي</Link>
    </section>
  )
}

function GuideList({ items, emptyText }: { items: readonly string[]; emptyText: string }) {
  return items.length > 0 ? (
    <ul className="list-disc space-y-1 ps-5">{items.map((item, i) => <li key={i}>{item}</li>)}</ul>
  ) : <p>{emptyText}</p>
}
