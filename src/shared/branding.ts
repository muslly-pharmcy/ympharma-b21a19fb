import { PHARMACY_LOCATION, PHARMACY_MAPS } from '@/shared/pharmacy-location'
import { PHARMACY_FACILITY_HOURS_AR, PHARMACY_HOURS_LABEL_AR, PHARMACY_OPENING_HOURS_SCHEMA, PHARMACY_LANDLINE, PHARMACY_LANDLINE_SCHEMA } from '@/shared/pharmacy-contact'
import { PHARMACY_WHATSAPP_NUMBERS } from '@/lib/whatsapp/order-message'
import almoslyLogo from '@/assets/almosly-logo-optimized.webp'
import amce10WebLogo from '@/assets/musally-brand-2026.webp'
import amce10GlassLockup from '@/assets/musally-glass-lockup-2026.webp'
import amce10Symbol from '@/assets/musally-brand-symbol-2026.webp'

// Website identity only. Print/invoice branding is intentionally unchanged.
export const WEBSITE_BRAND = {
  logo: amce10WebLogo,
  glassLockup: amce10GlassLockup,
  symbol: amce10Symbol,
  nameAr: 'المصلي للرعاية الصحية',
} as const

// Central pharmacy branding — single source of truth for name, logo, and contact info.
export const PHARMACY = {
  nameAr: 'صيدلية المصلي',
  nameEn: 'Almosly Pharmacy',

  tagline: 'رعاية دوائية ذكية في عدن',
  taglineEn: 'Smart pharmaceutical care in Aden',
  description:
    'صيدلية المصلي — رعاية دوائية موثوقة في عدن مع مساعد ذكاء صناعي، صرف الوصفات، وتوصيل الأدوية.',
  logo: almoslyLogo,
  phone: '+967 782 878 280',
  landline: PHARMACY_LANDLINE,
  landlineSchema: PHARMACY_LANDLINE_SCHEMA,
  whatsapp: '+967782878280',
  whatsappUrl: 'https://wa.me/967782878280',
  whatsappContacts: PHARMACY_WHATSAPP_NUMBERS.map((number) => ({
    number, display: `+${number}`, url: `https://wa.me/${number}`,
  })),
  email: 'info@muslly.com',
  facebookUrl: 'https://business.facebook.com/latest/home/?asset_id=1170639849472726&business_id=2157569191654292',
  addressAr: PHARMACY_LOCATION.addressAr,
  addressEn: PHARMACY_LOCATION.addressEn,
  mapsUrl: PHARMACY_MAPS.place,
  directionsUrl: PHARMACY_MAPS.directions,
  hoursAr: PHARMACY_FACILITY_HOURS_AR,
  hoursLabelAr: PHARMACY_HOURS_LABEL_AR,
  openingHoursSpecification: PHARMACY_OPENING_HOURS_SCHEMA,
  // Regulatory identity. Values stay null until the owner supplies the
  // verified data — the UI hides each row rather than showing invented data.
  license: {
    number: '1255/1288' as string | null,
    authority: 'وزارة الصحة العامة والسكان' as string | null,
    expiresOn: null as string | null,
    responsiblePharmacist: 'د. محمد علي المصلي' as string | null,
  },
} as const

