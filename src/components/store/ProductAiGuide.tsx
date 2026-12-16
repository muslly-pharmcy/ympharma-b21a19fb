import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { BookOpen, Loader2 } from 'lucide-react'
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
  const { data, isLoading } = useQuery({
    queryKey: ['storefront', 'product', productId, 'reviewed-medication-guide'],
    queryFn: () => fn({ data: { productId } }),
    enabled: canMatch,
    staleTime: 10 * 60_000,
  })

  if (isLoading) {
    return (
      <p role="status" className="flex items-center gap-2 rounded-2xl bg-muted p-4 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> جارٍ التحقق من توفر نشرة مطابقة…
      </p>
    )
  }
  if (!data) {
    if (!showReviewNotice) return null
    return (
      <div className="rounded-2xl border border-border bg-muted p-4 text-sm text-muted-foreground">
        لا توجد نشرة مطابقة راجعها الصيدلي لهذا الصنف بعد. اسأل الصيدلي عن الجرعة وطريقة الاستخدام والتداخلات قبل الاستعمال.
      </div>
    )
  }

  return (
    <section className="space-y-3 rounded-2xl border border-primary/15 bg-primary/5 p-4">
      <h2 className="flex items-center gap-2 text-sm font-bold text-primary">
        <BookOpen className="h-4 w-4" aria-hidden="true" /> دليل الدواء المراجع
      </h2>
      <p className="text-sm leading-6 text-foreground">{data.summary}</p>
      {SECTIONS.map(({ key, label }) => {
        const items = data[key]
        if (!items.length) return null
        return (
          <div key={key}>
            <h3 className="text-xs font-semibold text-foreground">{label}</h3>
            <ul className="mt-1 list-disc space-y-1 ps-5 text-sm leading-6 text-muted-foreground">
              {items.map((item, i) => <li key={i}>{item}</li>)}
            </ul>
          </div>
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
