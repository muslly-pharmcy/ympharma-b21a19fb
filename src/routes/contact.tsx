import { createFileRoute } from '@tanstack/react-router'
import { Phone, Mail, MapPin, MessageCircle, Clock } from 'lucide-react'
import { PHARMACY_MAPS } from '@/shared/pharmacy-location'
import { PHARMACY } from '@/shared/branding'

export const Route = createFileRoute('/contact')({
  head: () => ({
    meta: [
      { title: `تواصل معنا — ${PHARMACY.nameAr}` },
      { name: 'description', content: `تواصل مع ${PHARMACY.nameAr} عبر الهاتف، واتساب، أو البريد الإلكتروني — ${PHARMACY.addressAr}. ساعات عمل الصيدلية: ${PHARMACY.hoursLabelAr}.` },
      { property: 'og:title', content: `تواصل معنا — ${PHARMACY.nameAr}` },
      { property: 'og:description', content: `الصيدلية في ${PHARMACY.addressAr} مفتوحة ${PHARMACY.hoursLabelAr}.` },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
      { property: 'og:url', content: 'https://muslly.com/contact' },
    ],
    links: [{ rel: 'canonical', href: 'https://muslly.com/contact' }],
  }),
  component: ContactPage,
})

function ContactPage() {
  const mapEmbed = PHARMACY_MAPS.embed

  const cards = [
    { icon: Phone, title: 'الهاتف', value: PHARMACY.phone, href: `tel:${PHARMACY.phone.replace(/\s/g, '')}`, color: 'text-primary' },
    { icon: Phone, title: 'الهاتف الأرضي', value: PHARMACY.landline.display, href: PHARMACY.landline.telUri, color: 'text-primary' },
    ...PHARMACY.whatsappContacts.map((contact, index) => ({ icon: MessageCircle, title: index === 0 ? 'واتساب — الرقم الأول' : 'واتساب — الرقم الثاني', value: contact.display, href: contact.url, color: 'text-green-600' })),
    { icon: Mail, title: 'البريد الإلكتروني', value: PHARMACY.email, href: `mailto:${PHARMACY.email}`, color: 'text-primary' },
    { icon: MapPin, title: 'العنوان', value: PHARMACY.addressAr, href: PHARMACY.mapsUrl, color: 'text-primary' },
  ]

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-8 py-10 space-y-10">
      <header className="text-center space-y-3">
        <img src={PHARMACY.logo} alt={PHARMACY.nameAr} className="w-20 h-20 mx-auto rounded-2xl bg-primary/5 p-3" />
        <h1 className="text-3xl md:text-4xl font-bold text-gray-900">تواصل مع {PHARMACY.nameAr}</h1>
        <p className="text-gray-600">نحن هنا لخدمتك — تواصل معنا في أي وقت.</p>
      </header>

      <section id="contact-options" aria-label="خيارات التواصل مع الصيدلية" className="grid scroll-mt-24 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ icon: Icon, title, value, href, color }) => (
          <a key={title} href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer"
             className="p-5 rounded-2xl border border-gray-200 bg-white hover:shadow-md hover:border-primary/30 transition text-right">
            <Icon className={`w-8 h-8 mb-3 ${color}`} />
            <div className="text-sm text-gray-500 mb-1">{title}</div>
            <div className="font-semibold text-gray-900" dir={href.startsWith('tel:') || title === 'البريد الإلكتروني' || title.startsWith('واتساب') ? 'ltr' : 'rtl'}>{value}</div>
          </a>
        ))}
      </section>

      <div className="flex flex-wrap justify-center gap-3">
        <a href={PHARMACY.directionsUrl} target="_blank" rel="noreferrer"
           className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 font-semibold text-white">
          <MapPin className="h-5 w-5" aria-hidden /> الاتجاهات من موقعك الحالي (GPS)
        </a>
      </div>

      <section id="insurance-access" aria-labelledby="insurance-access-title" className="scroll-mt-24 rounded-2xl border border-primary/15 bg-primary/5 p-5 text-right md:p-6">
        <h2 id="insurance-access-title" className="text-lg font-bold text-foreground">معلومات خدمة التأمين</h2>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          يمكنك معرفة طريقة الانضمام لدى فريق الصيدلية في زيارتك المعتادة. الخدمة اختيارية،
          وتفعيل الحساب من الموقع غير متاح حاليًا.
        </p>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          لا ترسل رقم بطاقة التأمين أو صورها أو قائمة أدويتك عبر هذا القسم. سجل الصرف شخصي ولا يظهر للزوار.
        </p>
      </section>

      <section className="grid md:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-primary/5 border border-primary/10">
          <h2 className="font-bold text-gray-900 mb-4 flex items-center gap-2"><Clock className="w-5 h-5 text-primary" />ساعات العمل</h2>
          <ul className="space-y-2 text-gray-700">
            {PHARMACY.hoursAr.map((h) => (
              <li key={h.day} className="flex justify-between border-b border-primary/10 pb-2">
                <span className="font-medium">{h.day}</span>
                <span className="text-gray-600">{h.time}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl overflow-hidden border border-gray-200 min-h-[280px]">
          <iframe
            title="خريطة صيدلية المصلي"
            src={mapEmbed}
            className="w-full h-full min-h-[280px]"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      </section>

      <section className="rounded-2xl border border-primary/10 bg-white p-6 text-right">
        <h2 className="mb-3 text-lg font-bold text-gray-900">كيف تتواصل مع الصيدلية؟</h2>
        <p className="text-sm leading-7 text-gray-700">
          للاستفسار عن توفر دواء أو عبوة أو منتج صحي، يمكنك الاتصال بالأرقام المنشورة أعلاه
          أو إرسال رسالة واتساب تتضمن اسم الصنف وتركيزه واسم الشركة إن توفر.
          يفحص فريق الصيدلية تفاصيل الطلب قبل تأكيد التوفر والسعر وطريقة التسليم.
        </p>
        <p className="mt-3 text-sm leading-7 text-gray-700">
          إذا كان الدواء يتطلب وصفة، فستحتاج إلى مراجعة صيدلانية قبل صرفه.
          لا ترسل بيانات صحية حساسة عبر روابط عامة؛ استخدم القناة المخصصة للطلبات
          واتبع تعليمات فريق الصيدلية. تظهر ساعات العمل والعنوان في هذه الصفحة
          لتختار وسيلة التواصل المناسبة.
        </p>
      </section>
    </div>
  )
}
