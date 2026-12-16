import { createFileRoute, Link } from '@tanstack/react-router'
import { Droplets, Footprints, Heart, MessageCircle, Sparkles, Sun } from 'lucide-react'
import { PHARMACY } from '@/shared/branding'
import { GUEST_INQUIRY_CONTACT } from '@/lib/guest-inquiry'

const CANONICAL = 'https://muslly.com/women-care'
const TITLE = 'العناية والجمال للنساء | صيدلية المصلي'
const DESCRIPTION = 'العناية بالبشرة والشعر، العناية الشخصية، وعادات صحية لإدارة الوزن بمراجعة صيدلي، مع استفسار مباشر عبر واتساب صيدلية المصلي في عدن دون حساب.'
const contact = PHARMACY.whatsappUrl

type Lang = 'ar' | 'en'

const COPY = {
  ar: {
    badge: 'عناية المصلي للنساء',
    title: 'العناية والجمال، على طريقتكِ',
    intro:
      'محتارة من أين تبدئين؟ اسألينا مباشرة. يراجع الصيدلي استفساركِ ويؤكد التوفر والسعر في المحادثة قبل أي طلب. لا تحتاجين إلى حساب.',
    ask: 'اسألي عن التوفر على واتساب',
    contactNote: `يفتح ${GUEST_INQUIRY_CONTACT.labelAr}. لا تُرسل أي رسالة تلقائيًا.`,
    shop: 'تصفّحي المتجر',
    switchLabel: 'English',
    review: 'مراجعة صيدلي',
    sections: [
      {
        icon: Sun,
        title: 'البشرة والشعر',
        body: 'روتين بسيط يكفي للبداية: تنظيف لطيف، ترطيب، وحماية من الشمس. للشعر: غسل لطيف وتقليل الحرارة. اختاري المستحضرات حسب نوع بشرتكِ وشعركِ بدل تجربة عدة منتجات دفعة واحدة.',
        review: 'يراجع الصيدلي اختياركِ ويشرح طريقة الاستخدام قبل التأكيد.',
        source: { href: 'https://www.aad.org/public/everyday-care/skin-care-basics/care/skin-care-budget', label: 'دليل الأكاديمية الأمريكية للأمراض الجلدية' },
      },
      {
        icon: Droplets,
        title: 'العناية الشخصية',
        body: 'مستلزمات النظافة اليومية والعناية بالجسم. إذا كانت بشرتكِ حساسة، اسألي عن الخيارات الخالية من العطور، وجرّبي منتجًا واحدًا جديدًا في كل مرة.',
        review: 'اسألي الصيدلي عمّا يناسبكِ؛ لا نعرض توفرًا أو أسعارًا غير مؤكدة هنا.',
        source: null,
      },
      {
        icon: Footprints,
        title: 'إدارة الوزن بدون وعود سريعة',
        body: 'ابدئي بعادة تقدرين تستمرين عليها: حركة تناسبكِ، وجبات متوازنة، ونوم منتظم. لا نعد بنتيجة محددة ولا نوصي هنا بأدوية أو خلطات للتنحيف. إذا كنتِ حاملًا أو مرضعة أو لديكِ حالة صحية، استشيري فريق الرعاية قبل بدء أي خطة.',
        review: 'يمكن للصيدلي الإجابة عن أسئلتكِ العامة وتوجيهكِ إلى الطبيب عند الحاجة.',
        source: { href: 'https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html', label: 'دليل العادات الصحية من CDC' },
      },
    ],
    disclaimer:
      'هذه إرشادات عامة، وليست تشخيصًا أو خطة علاج. لا ترسلي صور وصفات أو بيانات صحية أو رقم هاتف أو عنوانًا في رسالة الاستفسار الأولى.',
  },
  en: {
    badge: 'Almosly care for women',
    title: 'Care and beauty, your way',
    intro:
      'Not sure where to start? Ask us directly. A pharmacist reviews your question and confirms availability and price in the chat before any order. No account needed.',
    ask: 'Ask about availability on WhatsApp',
    contactNote: `Opens ${GUEST_INQUIRY_CONTACT.labelEn}. No message is sent automatically.`,
    shop: 'Browse the store',
    switchLabel: 'العربية',
    review: 'Pharmacist review',
    sections: [
      {
        icon: Sun,
        title: 'Skin and hair',
        body: 'A simple routine is enough to begin: gentle cleansing, moisturising and sun protection. For hair: gentle washing and less heat. Choose products for your skin and hair type instead of trying several at once.',
        review: 'A pharmacist reviews your choice and explains how to use it before confirming.',
        source: { href: 'https://www.aad.org/public/everyday-care/skin-care-basics/care/skin-care-budget', label: 'American Academy of Dermatology guide' },
      },
      {
        icon: Droplets,
        title: 'Personal care',
        body: 'Everyday hygiene and body-care essentials. If your skin is sensitive, ask about fragrance-free options and try one new product at a time.',
        review: 'Ask the pharmacist what suits you; we do not show unconfirmed availability or prices here.',
        source: null,
      },
      {
        icon: Footprints,
        title: 'Healthy weight, no quick promises',
        body: 'Start with a habit you can keep: movement that suits you, balanced meals and regular sleep. We do not promise a specific result and do not recommend slimming medicines or mixtures here. If you are pregnant, breastfeeding or have a health condition, talk to your care team before starting any plan.',
        review: 'The pharmacist can answer general questions and refer you to a doctor when needed.',
        source: { href: 'https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html', label: 'CDC healthy habits guide' },
      },
    ],
    disclaimer:
      'This is general guidance, not a diagnosis or treatment plan. Do not send prescription photos, health details, a phone number or an address in your first inquiry message.',
  },
} as const

export const Route = createFileRoute('/women-care')({
  validateSearch: (search: Record<string, unknown>): { lang?: 'en' } =>
    search['lang'] === 'en' ? { lang: 'en' } : {},
  head: () => ({
    meta: [
      { title: TITLE },
      { name: 'description', content: DESCRIPTION },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: DESCRIPTION },
      { property: 'og:type', content: 'website' },
      { property: 'og:url', content: CANONICAL },
      { name: 'twitter:card', content: 'summary' },
    ],
    links: [{ rel: 'canonical', href: CANONICAL }],
  }),
  component: WomenCarePage,
})

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary dark:focus-visible:outline-emerald-300'
const card =
  'rounded-3xl border border-gray-200 bg-white p-5 sm:p-6 dark:border-slate-700 dark:bg-slate-900'

function WomenCarePage() {
  const { lang: picked } = Route.useSearch()
  const lang: Lang = picked === 'en' ? 'en' : 'ar'
  const t = COPY[lang]
  return (
    <main
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      lang={lang}
      className="mx-auto max-w-5xl space-y-6 px-4 pb-24 pt-24 text-start sm:px-6"
    >
      <section className="rounded-[2rem] border border-primary/15 bg-linear-to-bl from-rose-50 via-white to-emerald-50 p-6 sm:p-10 dark:border-slate-700 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p className="inline-flex items-center gap-2 text-sm font-bold text-primary dark:text-emerald-300">
            <Sparkles className="h-4 w-4" aria-hidden /> {t.badge}
          </p>
          <Link
            to="/women-care"
            search={lang === 'ar' ? { lang: 'en' } : {}}
            lang={lang === 'ar' ? 'en' : 'ar'}
            className={`inline-flex min-h-11 items-center rounded-xl border border-primary/25 bg-white px-4 text-sm font-semibold text-primary dark:border-slate-600 dark:bg-slate-800 dark:text-emerald-200 ${focusRing}`}
          >
            {t.switchLabel}
          </Link>
        </div>
        <h1 className="text-3xl font-black leading-tight text-gray-900 sm:text-5xl dark:text-slate-50">{t.title}</h1>
        <p className="mt-4 max-w-xl text-sm leading-7 text-gray-700 dark:text-slate-300">{t.intro}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <a
            href={contact}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800 ${focusRing}`}
          >
            <MessageCircle className="h-4 w-4" aria-hidden /> {t.ask}
          </a>
          <Link
            to="/shop"
            search={{ page: 1 }}
            className={`inline-flex min-h-11 items-center rounded-xl border border-primary/25 bg-white px-5 py-3 text-sm font-semibold text-primary dark:border-slate-600 dark:bg-slate-800 dark:text-emerald-200 ${focusRing}`}
          >
            {t.shop}
          </Link>
        </div>
        <p className="mt-3 text-xs leading-6 text-gray-600 dark:text-slate-400">{t.contactNote}</p>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        {t.sections.map((s) => (
          <section key={s.title} className={card}>
            <h2 className="flex items-center gap-2 text-xl font-bold text-gray-900 dark:text-slate-50">
              <s.icon className="h-5 w-5 shrink-0 text-primary dark:text-emerald-300" aria-hidden /> {s.title}
            </h2>
            <p className="mt-3 text-sm leading-7 text-gray-700 dark:text-slate-300">{s.body}</p>
            <p className="mt-3 rounded-xl bg-primary/5 p-3 text-sm leading-6 text-gray-800 dark:bg-emerald-950 dark:text-slate-200">
              <span className="font-bold">{t.review}: </span>
              {s.review}
            </p>
            {s.source && (
              <a
                className={`mt-3 inline-block text-sm text-primary underline dark:text-emerald-300 ${focusRing}`}
                href={s.source.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {s.source.label}
              </a>
            )}
          </section>
        ))}
      </div>
      <div className="flex items-start gap-2 rounded-2xl bg-primary/5 p-4 text-sm leading-6 text-gray-700 dark:bg-slate-800 dark:text-slate-200">
        <Heart className="mt-1 h-4 w-4 shrink-0 text-primary dark:text-emerald-300" aria-hidden />
        <p>{t.disclaimer}</p>
      </div>
    </main>
  )
}
