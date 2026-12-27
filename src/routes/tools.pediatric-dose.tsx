import { createFileRoute, Link } from '@tanstack/react-router'
import { Baby, AlertTriangle } from 'lucide-react'
import { Reveal } from '@/shared/components/motion/Reveal'

export const Route = createFileRoute('/tools/pediatric-dose')({
  head: () => {
    const title = 'إرشاد جرعات الأطفال — صيدلية المصلي'
    const description = 'معلومات للتحضير لمراجعة جرعة الطفل مع الصيدلي؛ لا تتضمن الأداة حاسبة جرعات طبية.'
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' },
        { name: 'twitter:card', content: 'summary' },
      ],
      links: [{ rel: 'canonical', href: 'https://muslly.com/tools/pediatric-dose' }],
    }
  },
  component: PediatricDose,
})

function PediatricDose() {
  return (
    <div dir="rtl" className="mx-auto max-w-2xl px-4 py-10">
      <Reveal className="mb-6 text-center">
        <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
          <Baby className="h-6 w-6" aria-hidden />
        </span>
        <h1 className="text-fluid-title font-black text-gray-900">إرشاد جرعات الأطفال</h1>
      </Reveal>
      <section role="status" className="glass-card p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-amber-800">
          <AlertTriangle className="h-5 w-5" aria-hidden />
          حساب الجرعة غير متاح حاليًا
        </h2>
        <p className="mt-3 text-sm leading-7 text-gray-700">
          لا يمكن تحديد جرعة من الوزن والعمر وحدهما. لا تتوفر هنا بيانات مؤكدة عن المستحضر والتركيز والوصفة لكل حالة؛
          لذلك لا تصدر الأداة جرعة رقمية أو توصية علاجية.
        </p>
        <h3 className="mt-5 text-sm font-bold">جهّز هذه المعلومات لمراجعة الصيدلي أو الطبيب</h3>
        <ul className="mt-2 list-disc space-y-2 pr-5 text-sm leading-7 text-gray-700">
          <li>العبوة والنشرة الأصلية، واسم المادة الفعالة وشكل الدواء وتركيزه كما هو مكتوب.</li>
          <li>عمر الطفل ووزنه الحالي والوصفة الطبية إن وجدت.</li>
          <li>الأدوية الأخرى والحساسيات والحالات الصحية التي ينبغي إبلاغ المختص بها.</li>
        </ul>
        <p className="mt-4 text-xs leading-6 text-gray-600">لا تدخل بيانات الطفل في هذه الصفحة. إذا كنت غير متأكد من الجرعة، اطلب تأكيدها من المختص قبل إعطاء الدواء.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link to="/request" className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white">تواصل مع الصيدلية</Link>
          <Link to="/tools" className="rounded-xl border border-primary/25 px-4 py-2 text-sm font-semibold text-primary">كل الأدوات</Link>
        </div>
      </section>
    </div>
  )
}
