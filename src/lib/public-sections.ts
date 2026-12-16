import { guestInquiryUrl } from '@/lib/guest-inquiry'

/**
 * Discoverability map of the customer-facing pages a visitor can open without
 * an account. Only guest-accessible routes belong here — never /auth,
 * /checkout, /orders, account pages or staff tools.
 */
export type PublicSectionPath =
  | '/'
  | '/shop'
  | '/women-care'
  | '/search'
  | '/cart'
  | '/request'
  | '/ai-chat'
  | '/guides'
  | '/tools'
  | '/tools/pediatric-dose'
  | '/tools/interactions'
  | '/tools/symptoms'
  | '/tools/schedule'
  | '/tools/bmi'
  | '/delivery/aden'
  | '/contact'
  | '/about'
  | '/policies'

export type PublicSection =
  | { kind: 'route'; to: PublicSectionPath; ar: string; en: string }
  | { kind: 'external'; href: string; ar: string; en: string; noteAr: string }

export interface PublicSectionGroup {
  id: string
  ar: string
  en: string
  items: readonly PublicSection[]
}

const route = (to: PublicSectionPath, ar: string, en: string): PublicSection => ({
  kind: 'route',
  to,
  ar,
  en,
})

export const PUBLIC_SECTION_GROUPS: readonly PublicSectionGroup[] = [
  {
    id: 'shop',
    ar: 'التسوق',
    en: 'Shop',
    items: [
      route('/', 'الرئيسية', 'Home'),
      route('/shop', 'المتجر', 'Store'),
      route('/women-care', 'عناية المرأة', 'Women’s care'),
      route('/search', 'البحث عن منتج', 'Product search'),
      route('/cart', 'قائمة الاستفسار', 'Inquiry list'),
    ],
  },
  {
    id: 'pharmacist',
    ar: 'الوصفة والاستشارة',
    en: 'Prescription and advice',
    items: [
      route('/request', 'اطلب دواء أو استشارة', 'Request a medicine or advice'),
      route('/ai-chat', 'المساعد الذكي', 'Smart assistant'),
    ],
  },
  {
    id: 'knowledge',
    ar: 'معلومات وأدوات',
    en: 'Guides and tools',
    items: [
      route('/guides', 'الأدلة الدوائية', 'Medicine guides'),
      route('/tools', 'الأدوات الطبية', 'Health tools'),
      route('/tools/pediatric-dose', 'حاسبة جرعات الأطفال', 'Children’s dose calculator'),
      route('/tools/interactions', 'فاحص التداخلات الدوائية', 'Interaction checker'),
      route('/tools/symptoms', 'مرشد الأعراض', 'Symptom guide'),
      route('/tools/schedule', 'مخطط جدول الأدوية', 'Medicine schedule'),
      route('/tools/bmi', 'حاسبة كتلة الجسم والترطيب', 'BMI and hydration'),
    ],
  },
  {
    id: 'contact',
    ar: 'التوصيل والتواصل',
    en: 'Delivery and contact',
    items: [
      route('/delivery/aden', 'توصيل الأدوية في عدن', 'Delivery in Aden'),
      route('/contact', 'تواصل معنا', 'Contact us'),
      {
        kind: 'external',
        // Generic names-only draft to the published number; the visitor sends it herself.
        href: guestInquiryUrl([]),
        ar: 'واتساب الصيدلية',
        en: 'Pharmacy WhatsApp',
        noteAr: 'يفتح مسودة على رقم الصيدلية المنشور، ولا تُرسل تلقائيًا',
      },
      route('/about', 'من نحن', 'About'),
      route('/policies', 'السياسات والترخيص', 'Policies and licence'),
    ],
  },
]
