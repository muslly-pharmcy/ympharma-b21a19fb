import {
  Baby, BookOpen, Bot, CalendarClock, ClipboardList, FilePlus2, Home, Info, MessageCircle,
  Phone, Pill, Scale, Search, ShieldCheck, Sparkles, Stethoscope, Store, Truck, Wrench,
  type LucideIcon,
} from 'lucide-react'
import { buildGuestInquiryText, guestInquiryUrl } from '@/lib/guest-inquiry'

/**
 * Discoverability map of the customer-facing pages a visitor can open without
 * an account. Only guest-accessible routes belong here — never /auth,
 * /checkout, /orders, account pages or staff tools. Each destination appears once.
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

interface Labels {
  ar: string
  en: string
  icon: LucideIcon
}
export type PublicSection =
  | ({ kind: 'route'; to: PublicSectionPath } & Labels)
  | ({ kind: 'external'; href: string } & Labels)

export interface PublicSectionGroup {
  id: string
  ar: string
  en: string
  items: readonly PublicSection[]
}

const route = (to: PublicSectionPath, ar: string, en: string, icon: LucideIcon): PublicSection => ({
  kind: 'route',
  to,
  ar,
  en,
  icon,
})

/** High-value destinations shown as tiles at the top of the panel. */
export const PUBLIC_SECTION_TILES: readonly PublicSection[] = [
  route('/', 'الرئيسية', 'Home', Home),
  route('/shop', 'المتجر', 'Store', Store),
  route('/women-care', 'عناية المرأة', 'Women’s care', Sparkles),
  route('/search', 'بحث عن منتج', 'Search', Search),
  route('/cart', 'قائمة الاستفسار', 'Inquiry list', ClipboardList),
  {
    kind: 'external',
    // Generic names-only draft to the published number; the visitor sends it herself.
    href: guestInquiryUrl([]),
    ar: 'واتساب',
    en: 'WhatsApp',
    icon: MessageCircle,
  },
]

export const PUBLIC_SECTION_GROUPS: readonly PublicSectionGroup[] = [
  {
    id: 'services',
    ar: 'الخدمات والأدوات',
    en: 'Services and tools',
    items: [
      route('/request', 'طلب دواء أو استشارة', 'Request or advice', FilePlus2),
      route('/ai-chat', 'المساعد الذكي', 'Smart assistant', Bot),
      route('/guides', 'الأدلة الدوائية', 'Medicine guides', BookOpen),
      route('/tools', 'الأدوات الطبية', 'Health tools', Wrench),
      route('/tools/pediatric-dose', 'جرعات الأطفال', 'Children’s doses', Baby),
      route('/tools/interactions', 'التداخلات الدوائية', 'Interactions', Pill),
      route('/tools/symptoms', 'مرشد الأعراض', 'Symptom guide', Stethoscope),
      route('/tools/schedule', 'جدول الأدوية', 'Medicine schedule', CalendarClock),
      route('/tools/bmi', 'كتلة الجسم', 'BMI', Scale),
    ],
  },
  {
    id: 'contact',
    ar: 'التوصيل والتواصل',
    en: 'Delivery and contact',
    items: [
      route('/delivery/aden', 'التوصيل في عدن', 'Delivery in Aden', Truck),
      route('/contact', 'تواصل معنا', 'Contact us', Phone),
      { kind: 'external', href: `https://wa.me/967773934270?text=${encodeURIComponent(buildGuestInquiryText([]))}`, ar: 'واتساب — الرقم الثاني', en: 'WhatsApp — second number', icon: MessageCircle },
      route('/about', 'من نحن', 'About', Info),
      route('/policies', 'السياسات والترخيص', 'Policies', ShieldCheck),
    ],
  },
]
