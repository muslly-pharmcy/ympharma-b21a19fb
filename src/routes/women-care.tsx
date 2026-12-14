import { createFileRoute, Link } from '@tanstack/react-router'
import { Heart, MessageCircle, Sparkles, Sun, Footprints } from 'lucide-react'
import { PHARMACY } from '@/shared/branding'

const CANONICAL = 'https://muslly.com/women-care'
const TITLE = 'العناية والجمال للنساء | صيدلية المصلي'
const DESCRIPTION = 'ابدئي بروتين بسيط للبشرة وتعرّفي على عادات صحية لإدارة الوزن، مع تواصل مباشر مع صيدلية المصلي في عدن.'
const contact = PHARMACY.whatsappUrl

export const Route = createFileRoute('/women-care')({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: 'description', content: DESCRIPTION },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: DESCRIPTION },
      { property: 'og:url', content: CANONICAL },
    ],
    links: [{ rel: 'canonical', href: CANONICAL }],
  }),
  component: WomenCarePage,
})

function WomenCarePage() {
  return (
    <main dir="rtl" className="mx-auto max-w-5xl space-y-6 px-4 pb-24 pt-24 sm:px-6">
      <section className="rounded-[2rem] border border-primary/15 bg-gradient-to-bl from-rose-50 via-white to-emerald-50 p-6 sm:p-10">
        <p className="mb-3 inline-flex items-center gap-2 text-sm font-bold text-primary">
          <Sparkles className="h-4 w-4" aria-hidden /> عناية المصلي للنساء
        </p>
        <h1 className="text-3xl font-black leading-tight text-gray-900 sm:text-5xl">العناية والجمال، على طريقتكِ</h1>
        <p className="mt-4 max-w-xl text-sm leading-7 text-gray-700">
          محتارة من أين تبدئين؟ كلمينا مباشرة. نساعدك تختاري ما يناسب احتياجكِ وميزانيتكِ،
          ونؤكد السعر والتوفر قبل الطلب. لا تحتاجين إلى حساب.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <a href={contact} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800">
            <MessageCircle className="h-4 w-4" aria-hidden /> كلمينا على واتساب
          </a>
          <Link to="/shop" search={{ page: 1 }} className="rounded-xl border border-primary/25 bg-white px-5 py-3 text-sm font-semibold text-primary">
            تصفّحي المتجر
          </Link>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-3xl border bg-white p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-xl font-bold text-gray-900">
            <Sun className="h-5 w-5 text-primary" aria-hidden /> البشرة والتجميل
          </h2>
          <p className="mt-3 text-sm leading-7 text-gray-700">روتين بسيط يكفي للبداية: تنظيف لطيف، ترطيب، وحماية من الشمس. اختاري المستحضرات حسب نوع بشرتك بدل تجربة عدة منتجات دفعة واحدة.</p>
          <a className="mt-3 inline-block text-sm text-primary underline" href="https://www.aad.org/public/everyday-care/skin-care-basics/care/skin-care-budget" target="_blank" rel="noopener noreferrer">دليل الأكاديمية الأمريكية للأمراض الجلدية</a>
        </section>
        <section className="rounded-3xl border bg-white p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-xl font-bold text-gray-900">
            <Footprints className="h-5 w-5 text-primary" aria-hidden /> إدارة الوزن بدون وعود سريعة
          </h2>
          <p className="mt-3 text-sm leading-7 text-gray-700">
            لو هدفكِ إدارة الوزن، ابدئي بعادة تقدرين تستمرين عليها: حركة تناسبك، وجبات متوازنة، أو نوم منتظم.
            لا نوصي هنا بأدوية أو خلطات للتنحيف. إذا كنتِ حاملًا أو مرضعة أو لديكِ حالة صحية، استشيري فريق الرعاية قبل بدء خطة لإنقاص الوزن.
          </p>
          <a className="mt-3 inline-block text-sm text-primary underline" href="https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html" target="_blank" rel="noopener noreferrer">دليل العادات الصحية من CDC</a>
        </section>
      </div>
      <div className="flex items-start gap-2 rounded-2xl bg-primary/5 p-4 text-sm leading-6 text-gray-700">
        <Heart className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden />
        <p>هذه إرشادات عامة، وليست تشخيصًا أو خطة علاج. لا ترسلي صور وصفات أو بيانات صحية في رسالة الاستفسار الأولى.</p>
      </div>
    </main>
  )
}
