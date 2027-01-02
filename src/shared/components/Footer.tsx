import { Link } from '@tanstack/react-router'
import { Phone, Mail, MapPin, MessageCircle, Clock } from 'lucide-react'
import { PHARMACY, WEBSITE_BRAND } from '@/shared/branding'
import { useAuth } from '@/context/AuthContext'

export function Footer() {
  const year = new Date().getFullYear()
  const { isAuthenticated } = useAuth()
  return (
    <footer className="musally-chrome mt-16 border-t backdrop-blur">
      <div className="max-w-[1920px] mx-auto px-4 md:px-8 py-10 grid gap-8 md:grid-cols-4">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <img src={WEBSITE_BRAND.logo} alt={WEBSITE_BRAND.nameAr} width={208} height={153} loading="lazy" className="musally-wordmark h-16 w-[5.45rem] shrink-0 object-contain" />
            <div className="min-w-0">
              <div className="truncate font-bold musally-display">{PHARMACY.nameAr}</div>
              <div className="truncate text-xs musally-copy">{PHARMACY.nameEn}</div>
            </div>
          </div>
          <p className="text-sm musally-copy leading-relaxed">{PHARMACY.description}</p>
        </div>


        <div>
          <h2 className="font-semibold musally-display mb-3">روابط سريعة</h2>
          <ul className="space-y-2 text-sm musally-copy">
            <li><Link to="/about" className="hover:text-primary">من نحن</Link></li>
            <li><Link to="/contact" className="hover:text-primary">تواصل معنا</Link></li>
            <li><Link to="/shop" search={{ page: 1 }} className="hover:text-primary">المتجر</Link></li>
            <li><Link to="/women-care" className="hover:text-primary">عناية المرأة</Link></li>
            {isAuthenticated && <li><Link to="/medical-directory" className="hover:text-primary">الدليل الطبي</Link></li>}
            <li><Link to="/guides" className="hover:text-primary">الأدلة الدوائية</Link></li>
            <li><Link to="/tools" className="hover:text-primary">الأدوات الطبية</Link></li>
            <li><Link to="/delivery/aden" className="hover:text-primary">توصيل الأدوية في عدن</Link></li>
            <li><Link to="/policies" className="hover:text-primary">السياسات والترخيص</Link></li>
          </ul>


        </div>

        <div>
          <h2 className="font-semibold musally-display mb-3">تواصل معنا</h2>
          <ul className="space-y-2 text-sm musally-copy">
            <li className="flex items-center gap-2"><Phone className="w-4 h-4 text-primary" /><a href={`tel:${PHARMACY.phone.replace(/\s/g, '')}`} dir="ltr">{PHARMACY.phone}</a></li>
            <li className="flex items-center gap-2">
              <Phone className="w-4 h-4 shrink-0 text-primary" />
              <a href={PHARMACY.landline.telUri} className="inline-flex flex-wrap gap-2"><span>الهاتف الأرضي</span><span dir="ltr">{PHARMACY.landline.display}</span></a>
            </li>
            {PHARMACY.whatsappContacts.map((contact, index) => (
              <li key={contact.number} className="flex items-center gap-2">
                <MessageCircle className="w-4 h-4 shrink-0 text-green-600" />
                <a href={contact.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 focus-visible:ring-2 focus-visible:ring-primary">
                  <span>واتساب — {index === 0 ? 'الرقم الأول' : 'الرقم الثاني'}</span><span dir="ltr">{contact.display}</span>
                </a>
              </li>
            ))}
            <li className="flex items-center gap-2"><Mail className="w-4 h-4 text-primary" /><a href={`mailto:${PHARMACY.email}`} dir="ltr">{PHARMACY.email}</a></li>
            <li className="flex items-start gap-2"><MapPin className="w-4 h-4 text-primary mt-0.5" /><a href={PHARMACY.mapsUrl} target="_blank" rel="noreferrer">{PHARMACY.addressAr}</a></li>
          </ul>
        </div>

        <div>
          <h2 className="font-semibold musally-display mb-3 flex items-center gap-2"><Clock className="w-4 h-4 text-primary" />ساعات العمل</h2>
          <ul className="space-y-2 text-sm musally-copy">
            {PHARMACY.hoursAr.map((h) => (
              <li key={h.day} className="flex justify-between gap-3">
                <span>{h.day}</span>
                <span className="musally-copy">{h.time}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-gray-200/60 py-4 text-center text-xs musally-copy">
        © {year} {PHARMACY.nameAr} — {PHARMACY.nameEn}. جميع الحقوق محفوظة.
      </div>
    </footer>
  )
}
