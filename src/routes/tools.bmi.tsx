import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { Scale } from 'lucide-react'

export const Route = createFileRoute('/tools/bmi')({
  head: () => {
    const title = 'حاسبة كتلة الجسم للبالغين — صيدلية المصلي'
    const description =
      'احسب مؤشر كتلة الجسم (BMI) للبالغين؛ مؤشر فرز عام وليس تشخيصًا أو توصية بكمية السوائل.'
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' },
        { name: 'twitter:card', content: 'summary' },
      ],
      links: [{ rel: 'canonical', href: 'https://muslly.com/tools/bmi' }],
    }
  },
  component: BmiTool,
})

function classify(bmi: number): { label: string; tone: string; advice: string } {
  if (bmi < 18.5)
    return { label: 'نقص في الوزن', tone: 'text-amber-700 bg-amber-50', advice: 'ناقش النتيجة مع مختص عند الحاجة.' }
  if (bmi < 25)
    return { label: 'وزن طبيعي', tone: 'text-emerald-700 bg-emerald-50', advice: 'لا تكفي النتيجة وحدها لتقييم الصحة.' }
  if (bmi < 30)
    return { label: 'زيادة في الوزن', tone: 'text-orange-700 bg-orange-50', advice: 'ناقش النتيجة مع مختص عند الحاجة.' }
  return { label: 'سمنة', tone: 'text-red-700 bg-red-50', advice: 'هذه فئة حسابية وليست تشخيصًا؛ ناقش النتيجة مع مختص.' }
}

function BmiTool() {
  const [weight, setWeight] = useState('')
  const [height, setHeight] = useState('')
  const [adult, setAdult] = useState(false)

  const result = useMemo(() => {
    const w = Number(weight)
    const hCm = Number(height)
    if (!adult || !Number.isFinite(w) || !Number.isFinite(hCm) || w <= 0 || hCm <= 0) return null
    const bmi = w / Math.pow(hCm / 100, 2)
    if (!Number.isFinite(bmi) || !Number.isFinite(bmi * 10)) return null
    return {
      bmi: Math.round(bmi * 10) / 10,
      ...classify(bmi),
    }
  }, [weight, height, adult])

  return (
    <div dir="rtl" className="mx-auto max-w-2xl px-4 py-10">
      <header className="mb-6 text-center">
        <span className="mb-2 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-white/60 px-3 py-1 text-[11px] font-semibold text-primary">
          أداة إرشادية · لا تغني عن استشارة الطبيب
        </span>
        <h1 className="text-2xl font-black text-foreground sm:text-3xl">حاسبة كتلة الجسم للبالغين</h1>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-7 text-muted-foreground">
          احسب مؤشراً رياضياً تقريبياً للبالغين فقط.
        </p>
      </header>

      <div className="glass-card space-y-4 rounded-3xl border border-white/40 p-5">
        <label className="block text-sm font-semibold text-foreground">
          الوزن (كجم)
          <input
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            inputMode="decimal"
            placeholder="70"
            className="mt-1 w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm outline-none focus:border-primary"
          />
        </label>
        <label className="block text-sm font-semibold text-foreground">
          الطول (سم)
          <input
            value={height}
            onChange={(e) => setHeight(e.target.value)}
            inputMode="decimal"
            placeholder="170"
            className="mt-1 w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm outline-none focus:border-primary"
          />
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={adult} onChange={e => setAdult(e.target.checked)} />
          أنا بالغ (20 سنة فأكثر) ولا ينطبق عليّ الحمل.
        </label>
      </div>

      <section className="mt-5 rounded-2xl border border-primary/10 bg-white p-5 text-right">
        <h2 className="mb-2 text-lg font-bold text-gray-900">ما معنى النتيجة؟</h2>
        <p className="text-sm leading-7 text-gray-700">
          يُحسب مؤشر كتلة الجسم بقسمة الوزن بالكيلوغرام على مربع الطول بالأمتار.
          وهو أداة فرز عامة للبالغين وليست تشخيصًا لنسبة الدهون أو حالة صحية محددة.
          لا يُفسَّر بالطريقة نفسها لدى الأطفال والحوامل والرياضيين ذوي الكتلة العضلية المرتفعة.
        </p>
        <p className="mt-2 text-sm leading-7 text-gray-700">
          لا تحدد الأداة احتياجًا يوميًا من الماء؛ تختلف الحاجة حسب العمر والنشاط والطقس والحالة الصحية.
          إذا كنت تعاني مرضًا يستدعي تقييد السوائل أو تتناول أدوية تؤثر في توازنها،
          فاستشر الطبيب لتحديد الكمية المناسبة لك.
        </p>
      </section>

      {result && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="glass-card rounded-3xl border border-white/40 p-5">
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Scale className="h-4 w-4" /> مؤشر كتلة الجسم
            </p>
            <p className="mt-1 text-3xl font-black text-foreground">{result.bmi}</p>
            <span className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-bold ${result.tone}`}>
              {result.label}
            </span>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">{result.advice}</p>
          </div>
        </div>
      )}
    </div>
  )
}
