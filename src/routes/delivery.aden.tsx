import { createFileRoute, Link } from '@tanstack/react-router'
import {
  MapPin,
  Phone,
  MessageCircle,
  Clock,
  ShieldCheck,
  Truck,
  ArrowLeft,
} from 'lucide-react'
import { ADEN_DELIVERY_DISTRICTS as DISTRICTS } from '@/lib/aden-delivery'
import { PHARMACY_ADDRESS_SCHEMA, PHARMACY_GEO_SCHEMA, PHARMACY_ENTITY_ID } from '@/shared/pharmacy-location'
import { PHARMACY } from '@/shared/branding'
import { Reveal, Stagger, RevealItem } from '@/shared/components/motion/Reveal'

const CANONICAL = 'https://muslly.com/delivery/aden'
const TITLE = 'توصيل الأدوية في عدن | صيدلية المصلي'
const DESCRIPTION =
  'استفسر عن توصيل الأدوية والمستلزمات من صيدلية المصلي داخل عدن، مع تأكيد التغطية والسعر والتوفّر وموعد التسليم لكل طلب.'

const FAQ = [
  { q: 'كم يستغرق التوصيل؟', a: 'يُراجع التوصيل لكل طلب حسب المديرية وتوفّر المندوب. نؤكد الوقت المتوقع عند قبول الطلب.' },
  { q: 'ما رسوم التوصيل؟', a: 'تُؤكّد الرسوم للعميل حسب المنطقة قبل الإرسال.' },
  { q: 'كيف أسلّم وصفة؟', a: 'اسأل الصيدلي عن قناة التسليم المعتمدة. لا ترفقها باستفسار واتساب العام.' },
]

const SERVICE_FACTS = [
  { label: 'التغطية', value: 'حسب تأكيد الفريق' },
  { label: 'مدة التوصيل', value: 'تُؤكَّد لكل طلب' },
  { label: 'رسوم التوصيل', value: 'تُؤكَّد قبل الإرسال' },
  { label: 'المراجعة الصيدلانية', value: 'قبل الصرف' },
]

const STEPS = [
  { title: 'أرسل استفسارًا', desc: 'اذكر المديرية والغرض العام، دون وصفة أو تفاصيل صحية.' },
  { title: 'مراجعة صيدلانية', desc: 'يتحقق الفريق من الصنف وتوفره ويحدد الخطوة التالية.' },
  { title: 'تأكيد الخدمة', desc: 'يؤكد الفريق التغطية والسعر والرسوم والمدة قبل تثبيت الطلب.' },
  { title: 'التوصيل', desc: 'يُنسّق التوصيل بعد الموافقة على التفاصيل.' },
]

export const Route = createFileRoute('/delivery/aden')({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: 'description', content: DESCRIPTION },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: DESCRIPTION },
      { property: 'og:type', content: 'website' },
      { property: 'og:url', content: CANONICAL },
      { name: 'twitter:card', content: 'summary' },
      { name: 'twitter:title', content: TITLE },
      { name: 'twitter:description', content: DESCRIPTION },
    ],
    links: [{ rel: 'canonical', href: CANONICAL }],
    scripts: [
      {
        type: 'application/ld+json',
        children: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'Pharmacy',
          '@id': PHARMACY_ENTITY_ID,
          name: PHARMACY.nameAr,
          alternateName: [PHARMACY.nameEn, 'AL-MOSALI Pharmacy', 'Al Musali Pharmacy'],
          url: 'https://muslly.com/',
          telephone: PHARMACY.phone,
          contactPoint: PHARMACY.landlineSchema,
          openingHoursSpecification: PHARMACY.openingHoursSpecification,
          email: PHARMACY.email,
          address: PHARMACY_ADDRESS_SCHEMA,
          geo: PHARMACY_GEO_SCHEMA,
          hasMap: PHARMACY.mapsUrl,
          makesOffer: {
            '@type': 'Offer',
            itemOffered: {
              '@type': 'Service',
              name: 'توصيل الأدوية داخل عدن',
              serviceType: 'Medication delivery',
              provider: { '@id': PHARMACY_ENTITY_ID },
            },
            description:
              'يُراجع التوصيل لكل طلب وتؤكَّد التغطية والرسوم والمدة قبل الإرسال.',
          },
        }),
      },
      {
        type: 'application/ld+json',
        children: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: FAQ.map((f) => ({
            '@type': 'Question',
            name: f.q,
            acceptedAnswer: { '@type': 'Answer', text: f.a },
          })),
        }),
      },
    ],
  }),
  component: AdenDeliveryPage,
})

function AdenDeliveryPage() {
  return (
    <div dir="rtl" className="mx-auto max-w-5xl px-4 py-10">
      <Reveal className="text-center">
        <p className="mb-2 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-white/60 px-3 py-1 text-[11px] font-semibold text-primary backdrop-blur">
          <Truck className="h-3.5 w-3.5" aria-hidden /> خدمة توصيل داخل مديريات عدن
        </p>
        <h1 className="text-fluid-title font-black text-gray-900">توصيل الأدوية في عدن</h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-gray-600">
          استفسر من صيدلية المصلي عن التوصيل داخل عدن. يؤكّد الفريق التغطية والتوفّر وتفاصيل الخدمة لكل طلب.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <a
            href={PHARMACY.whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="press-scale inline-flex items-center gap-2 rounded-xl bg-green-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md"
          >
            <MessageCircle className="h-4 w-4" aria-hidden /> استفسار عام عبر واتساب
          </a>
          <Link
            to="/request"
            className="press-scale inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-md"
          >
            نموذج طلب دواء
          </Link>
          <Link
            to="/shop"
            className="press-scale inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-white/70 px-5 py-2.5 text-sm font-semibold text-primary backdrop-blur"
          >
            تصفح المتجر
          </Link>
        </div>
      </Reveal>

      <section className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {SERVICE_FACTS.map((f) => (
          <div key={f.label} className="glass-card p-4 text-center">
            <p className="text-sm font-bold text-gray-900">{f.value}</p>
            <p className="mt-1 text-[11px] text-gray-600">{f.label}</p>
          </div>
        ))}
      </section>

      <section className="mt-10">
        <h2 className="mb-4 text-lg font-bold text-gray-900">مديريات عدن التي يمكنك الاستفسار عنها</h2>
        <Stagger className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {DISTRICTS.map((d) => (
            <RevealItem key={d.name}>
              <div className="glass-card flex h-full flex-col gap-1 p-4">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-gray-900">
                  <MapPin className="h-4 w-4 text-primary" aria-hidden />
                  {d.name}
                </span>
                <span className="text-xs text-gray-600">تُؤكَّد التغطية مع الفريق</span>
              </div>
            </RevealItem>
          ))}
        </Stagger>
      </section>

      <section className="mt-10">
        <h2 className="mb-4 text-lg font-bold text-gray-900">كيف تطلب؟</h2>
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {STEPS.map((s, i) => (
            <li key={s.title} className="glass-card flex gap-3 p-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                {i + 1}
              </span>
              <div>
                <h3 className="text-sm font-bold text-gray-900">{s.title}</h3>
                <p className="mt-1 text-xs leading-6 text-gray-600">{s.desc}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-10 grid gap-3 sm:grid-cols-2">
        <div className="glass-card p-5">
          <h2 className="mb-3 inline-flex items-center gap-2 text-sm font-bold text-gray-900">
            <Clock className="h-4 w-4 text-primary" aria-hidden /> ساعات عمل الصيدلية
          </h2>
          <ul className="space-y-2 text-sm text-gray-600">
            {PHARMACY.hoursAr.map((h) => (
              <li key={h.day} className="flex justify-between gap-3">
                <span>{h.day}</span>
                <span className="text-gray-500">{h.time}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="glass-card p-5">
          <h2 className="mb-3 inline-flex items-center gap-2 text-sm font-bold text-gray-900">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden /> موقع الصيدلية والتواصل
          </h2>
          <ul className="space-y-2 text-sm text-gray-600">
            <li className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-primary" aria-hidden />
              <a href={`tel:${PHARMACY.phone.replace(/\s/g, '')}`} dir="ltr">
                {PHARMACY.phone}
              </a>
            </li>
            <li className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-primary" aria-hidden />
              <a href={PHARMACY.landline.telUri} className="inline-flex flex-wrap gap-2">
                <span>الهاتف الأرضي</span><span dir="ltr">{PHARMACY.landline.display}</span>
              </a>
            </li>
            {PHARMACY.whatsappContacts.map((contact, index) => (
              <li key={contact.number} className="flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-green-600" aria-hidden />
                <a href={contact.url} target="_blank" rel="noreferrer" className="inline-flex flex-wrap gap-2">
                  <span>واتساب — {index === 0 ? 'الرقم الأول' : 'الرقم الثاني'}</span><span dir="ltr">{contact.display}</span>
                </a>
              </li>
            ))}
            <li className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 text-primary" aria-hidden />
              <a href={PHARMACY.mapsUrl} target="_blank" rel="noreferrer">
                {PHARMACY.addressAr}
              </a>
            </li>
            <li className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 text-primary" aria-hidden />
              <a href={PHARMACY.directionsUrl} target="_blank" rel="noreferrer">الاتجاهات من موقعك الحالي (GPS)</a>
            </li>
          </ul>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="mb-4 text-lg font-bold text-gray-900">الرسوم وأوقات التوصيل</h2>
        <div className="glass-card space-y-3 p-5 text-sm leading-7 text-gray-600">
          <p>
            يُراجع التوصيل لكل طلب حسب المديرية، ولا تعني ساعات الفرع أن خدمة التوصيل متاحة في الوقت نفسه.
          </p>
          <p>
            إذا كان الصنف يحتاج تبريدًا، يتحقق الصيدلي من ملاءمة النقل قبل تأكيد التوصيل.
          </p>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="mb-4 text-lg font-bold text-gray-900">أسئلة شائعة عن التوصيل في عدن</h2>
        <div className="space-y-3">
          {FAQ.map((f) => (
            <details key={f.q} className="glass-card p-4">
              <summary className="cursor-pointer text-sm font-bold text-gray-900">{f.q}</summary>
              <p className="mt-2 text-sm leading-7 text-gray-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="mb-4 text-lg font-bold text-gray-900">قبل ما تطلب — اقرأ الدليل الدوائي</h2>
        <div className="glass-card flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm leading-7 text-gray-600">
            أدلة عربية مراجَعة صيدلانياً عن أكثر الأدوية استخداماً: الجرعات، التحذيرات،
            والتداخلات الدوائية.
          </p>
          <Link
            to="/guides"
            className="inline-flex items-center gap-1 text-sm font-semibold text-primary"
          >
            تصفّح الأدلة
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      </section>
    </div>
  )
}
