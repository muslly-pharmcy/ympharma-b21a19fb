import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { BookOpen, Loader2, AlertCircle, RefreshCw } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { getProductAiGuide } from '@/lib/ai/gemini-product-descriptions.functions'

const SECTIONS = [
  { key: 'indications', label: 'الاستخدامات الواردة في المرجع' },
  { key: 'dosage', label: 'الجرعة وطريقة الاستعمال الواردتان في المرجع' },
  { key: 'interactions', label: 'التداخلات والتحذيرات المذكورة في المرجع' },
  { key: 'ingredients', label: 'المكوّنات' },
  { key: 'precautions', label: 'تحذيرات واحتياطات' },
] as const

interface Props {
  productId: string
  canMatch: boolean
  showReviewNotice: boolean
}

export function ProductAiGuide({ productId, canMatch, showReviewNotice }: Props) {
  const fn = useServerFn(getProductAiGuide)
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['storefront', 'product', productId, 'reviewed-medication-guide'],
    queryFn: () => fn({ data: { productId } }),
    enabled: canMatch,
    staleTime: 10 * 60_000,
  })

  if (!canMatch) {
    return (
      <section aria-label="دليل الدواء المراجع" className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="flex items-center gap-2 font-bold text-foreground">
          <BookOpen className="h-5 w-5 text-primary" aria-hidden="true" /> دليل الدواء المراجع
        </h2>
        <p className="text-sm leading-6 text-muted-foreground">
          لم تكتمل بيانات مطابقة نشرة هذا الصنف. لا يمكن عرض جرعة أو تداخلات غير مؤكدة.
        </p>
        {showReviewNotice && <p className="text-sm text-muted-foreground">يجب مراجعة الصيدلي قبل الاستعمال.</p>}
        <Link to="/contact" className="inline-flex min-h-11 items-center font-semibold text-primary underline">تواصل مع الصيدلي</Link>
      </section>
    )
  }

  if (isLoading) {
    return (
      <p role="status" className="flex items-center gap-2 rounded-2xl bg-muted p-4 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> جارٍ التحقق من توفر نشرة مطابقة…
      </p>
    )
  }
  if (isError) {
    return (
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="flex items-center gap-2 font-bold text-foreground">
          <AlertCircle className="h-5 w-5 text-primary" aria-hidden="true" /> دليل الدواء المراجع
        </h2>
        <p role="status" className="text-sm leading-6 text-muted-foreground">تعذر تحميل الدليل الآن. لا يعني ذلك عدم وجود نشرة أو تداخلات.</p>
        <button type="button" disabled={isFetching} onClick={() => void refetch()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold text-primary disabled:opacity-50">
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> إعادة المحاولة
        </button>
      </section>
    )
  }
  if (!data) {
    return (
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="flex items-center gap-2 font-bold text-foreground">
          <BookOpen className="h-5 w-5 text-primary" aria-hidden="true" /> دليل الدواء المراجع
        </h2>
        <p className="text-sm leading-6 text-muted-foreground">لا توجد نشرة مطابقة راجعها الصيدلي لهذا الصنف بعد.</p>
        <Link to="/contact" className="inline-flex min-h-11 items-center font-semibold text-primary underline">اسأل الصيدلي عن الجرعة وطريقة الاستخدام والتداخلات</Link>
      </section>
    )
  }

  return (
    <section className="space-y-3 rounded-2xl border border-primary/15 bg-primary/5 p-4">
      <h2 className="flex items-center gap-2 text-base font-bold text-primary">
        <BookOpen className="h-4 w-4" aria-hidden="true" /> دليل الدواء المراجع
      </h2>
      <p className="text-sm leading-6 text-foreground">{data.summary}</p>
      {SECTIONS.map(({ key, label }) => {
        const items = data[key]
        if (!items.length) return null
        return (
          <details key={key} className="rounded-xl border border-border bg-card p-3">
            <summary className="cursor-pointer text-sm font-semibold text-foreground">{label}</summary>
            <ul className="mt-1 list-disc space-y-1 ps-5 text-sm leading-6 text-muted-foreground">
              {items.map((item, i) => <li key={i}>{item}</li>)}
            </ul>
          </details>
        )
      })}
      {data.interactions.length === 0 && (
        <p className="text-xs text-muted-foreground">عدم عرض تداخلات هنا لا يعني عدم وجودها. اسأل الصيدلي عن أدويتك الأخرى.</p>
      )}
      <p className="text-xs leading-6 text-muted-foreground">
        هذه معلومات من النشرة، وليست جرعة شخصية. آخر مراجعة: <time dateTime={data.reviewedOn} dir="ltr">{data.reviewedOn}</time>.{' '}
        <a className="font-semibold text-primary underline" href={data.sourceUrl} target="_blank" rel="noopener noreferrer">اقرأ نشرة الاستخدام</a>.
      </p>
      {data.compendialReference && (
        <p className="text-xs leading-6 text-muted-foreground">
          مرجع مواصفات المادة، وليس مصدر الجرعة:{' '}
          <a className="font-semibold text-primary underline" href={data.compendialReference.url} target="_blank" rel="noopener noreferrer">
            {data.compendialReference.monograph} ({data.compendialReference.edition})
          </a>
        </p>
      )}
    </section>
  )
}
