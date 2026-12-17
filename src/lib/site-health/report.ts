import { PHARMACY_WHATSAPP_NUMBERS } from '@/lib/whatsapp/order-message'
import { PUBLIC_SECTION_GROUPS, PUBLIC_SECTION_TILES } from '@/lib/public-sections'

/**
 * Periodic site check: what is checked and how one result is judged.
 * Pure rules only — fetching and storage live in run.server.ts.
 */
export type CheckStatus = 'pass' | 'warn' | 'fail'
export type CheckGroup = 'pages' | 'store' | 'protected' | 'assets' | 'data'

export interface CheckResult {
  id: string
  group: CheckGroup
  label: string
  status: CheckStatus
  detail: string
  ms?: number
}

export interface SiteHealthSummary {
  status: 'healthy' | 'degraded' | 'failing'
  passed: number
  warnings: number
  failed: number
  total: number
}

/** The check runs twice a day at these UTC times (kept in step with the schedule). */
export const SITE_HEALTH_RUN_HOURS_UTC = [1, 13] as const
export const SITE_HEALTH_RUN_MINUTE_UTC = 34
export const SLOW_PAGE_MS = 5000

export const CHECK_GROUP_LABELS_AR: Record<CheckGroup, string> = {
  pages: 'صفحات الزوار',
  store: 'المتجر والاستفسار',
  protected: 'حماية صفحات الإدارة',
  assets: 'ملفات التطبيق',
  data: 'البيانات والاتصال',
}

/** Every guest page listed in the sections menu, once. */
export const PUBLIC_PAGE_CHECKS: readonly { path: string; label: string }[] = [
  ...PUBLIC_SECTION_TILES,
  ...PUBLIC_SECTION_GROUPS.flatMap((g) => g.items),
].flatMap((s) => (s.kind === 'route' ? [{ path: s.to, label: s.ar }] : []))

/** Staff and account pages: a visitor must never receive their content. */
export const PROTECTED_PAGE_CHECKS: readonly { path: string; label: string; marker: string }[] = [
  { path: '/control-tower', label: 'لوحة القيادة', marker: 'مركز التحكم الإداري' },
  { path: '/admin-storefront', label: 'صور وأقسام المتجر', marker: 'صور وأقسام المتجر' },
  { path: '/admin-inventory', label: 'المخزون', marker: 'إدارة المخزون' },
  { path: '/orders', label: 'طلبات العميل', marker: 'طلباتي' },
]

export const ASSET_CHECKS: readonly { path: string; label: string; mustContain: string }[] = [
  { path: '/manifest.webmanifest', label: 'ملف تثبيت التطبيق', mustContain: '"name"' },
  { path: '/sw.js', label: 'ملف العمل دون اتصال', mustContain: 'fetch' },
  { path: '/robots.txt', label: 'ملف محركات البحث', mustContain: 'User-agent' },
  { path: '/sitemap.xml', label: 'خريطة الموقع', mustContain: '<urlset' },
]

export interface FetchedPage {
  status: number
  body: string
  ms: number
  error?: string
}

export function judgePublicPage(path: string, label: string, page: FetchedPage): CheckResult {
  const base = { id: `page:${path}`, group: 'pages' as const, label, ms: page.ms }
  if (page.error) return { ...base, status: 'fail', detail: `تعذّر فتح الصفحة: ${page.error}` }
  if (page.status !== 200) return { ...base, status: 'fail', detail: `الصفحة أعادت الرمز ${page.status}` }
  if (!page.body.includes('<title')) return { ...base, status: 'fail', detail: 'الصفحة فُتحت بلا محتوى' }
  if (page.ms > SLOW_PAGE_MS) {
    return { ...base, status: 'warn', detail: `الصفحة بطيئة (${Math.round(page.ms / 100) / 10} ثانية)` }
  }
  return { ...base, status: 'pass', detail: 'تعمل' }
}

/** A staff page passes when the visitor is refused or gets a page without its content. */
export function judgeProtectedPage(
  check: { path: string; label: string; marker: string },
  page: FetchedPage,
): CheckResult {
  const base = { id: `protected:${check.path}`, group: 'protected' as const, label: check.label, ms: page.ms }
  if (page.error) return { ...base, status: 'warn', detail: `تعذّر التحقق: ${page.error}` }
  if (page.status === 200 && page.body.includes(check.marker)) {
    return { ...base, status: 'fail', detail: 'محتوى الصفحة ظهر لزائر غير مسجّل' }
  }
  if (page.status >= 500) return { ...base, status: 'warn', detail: `الصفحة أعادت الرمز ${page.status}` }
  return { ...base, status: 'pass', detail: 'محجوبة عن الزوار' }
}

export function judgeAsset(
  check: { path: string; label: string; mustContain: string },
  page: FetchedPage,
): CheckResult {
  const base = { id: `asset:${check.path}`, group: 'assets' as const, label: check.label, ms: page.ms }
  if (page.error) return { ...base, status: 'fail', detail: `تعذّر تحميل الملف: ${page.error}` }
  if (page.status !== 200) return { ...base, status: 'fail', detail: `الملف أعاد الرمز ${page.status}` }
  if (!page.body.includes(check.mustContain)) return { ...base, status: 'fail', detail: 'محتوى الملف غير صحيح' }
  return { ...base, status: 'pass', detail: 'سليم' }
}

const INQUIRY_BUTTON_TEXT = 'اسأل عن السعر والتوفر عبر واتساب'
const PRICE_WORDS = /ر\.ي|ريال|YER/

/** Store rules the owner set: inquiry button on cards, published number only, no login step, no prices. */
export function judgeStorePage(page: FetchedPage): CheckResult[] {
  const group = 'store' as const
  if (page.error || page.status !== 200) {
    return [{ id: 'store:open', group, label: 'فتح المتجر', status: 'fail', detail: page.error ?? `الرمز ${page.status}` }]
  }
  const buttons = page.body.split(INQUIRY_BUTTON_TEXT).length - 1
  const numbers = new Set(Array.from(page.body.matchAll(/wa\.me\/(\d+)/g), (m) => m[1] ?? ''))
  const wrongNumbers = [...numbers].filter((n) => !PHARMACY_WHATSAPP_NUMBERS.some((number) => number === n))
  return [
    {
      id: 'store:inquiry-button',
      group,
      label: 'زر الاستفسار على بطاقات المنتجات',
      status: buttons > 0 ? 'pass' : 'fail',
      detail: buttons > 0 ? `${buttons} بطاقة فيها الزر` : 'لا يظهر زر الاستفسار على أي بطاقة',
    },
    {
      id: 'store:whatsapp-number',
      group,
      label: 'رقم واتساب المنشور',
      status: wrongNumbers.length > 0 ? 'fail' : numbers.size > 0 ? 'pass' : 'warn',
      detail:
        wrongNumbers.length > 0
          ? 'يظهر رقم واتساب غير الرقم المنشور'
          : numbers.size > 0
            ? 'كل الروابط إلى الرقم المنشور'
            : 'لا يوجد رابط واتساب في الصفحة',
    },
    {
      id: 'store:no-login',
      group,
      label: 'لا يُطلب تسجيل الدخول من الزائر',
      status: page.body.includes('تسجيل الدخول') ? 'fail' : 'pass',
      detail: page.body.includes('تسجيل الدخول') ? 'يظهر طلب تسجيل الدخول في المتجر' : 'لا يوجد',
    },
    {
      id: 'store:no-prices',
      group,
      label: 'لا تُعرض أسعار للزائر',
      status: PRICE_WORDS.test(page.body) ? 'fail' : 'pass',
      detail: PRICE_WORDS.test(page.body) ? 'ظهرت عبارة سعر في المتجر' : 'لا توجد أسعار',
    },
  ]
}

export function judgeContactNumber(number: string): CheckResult {
  const ok = /^9677\d{8}$/.test(number)
  return {
    id: 'data:whatsapp-contact',
    group: 'data',
    label: 'رقم التواصل المعتمد',
    status: ok ? 'pass' : 'fail',
    detail: ok ? 'رقم يمني صحيح' : 'رقم التواصل غير صالح',
  }
}

export function summarizeChecks(results: readonly CheckResult[]): SiteHealthSummary {
  const failed = results.filter((r) => r.status === 'fail').length
  const warnings = results.filter((r) => r.status === 'warn').length
  const passed = results.length - failed - warnings
  return {
    status: failed > 0 ? 'failing' : warnings > 0 ? 'degraded' : 'healthy',
    passed,
    warnings,
    failed,
    total: results.length,
  }
}

/** Next scheduled run after `from`, in UTC. */
export function nextScheduledRun(from: Date): Date {
  for (let day = 0; day < 2; day++) {
    for (const hour of SITE_HEALTH_RUN_HOURS_UTC) {
      const at = new Date(
        Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + day, hour, SITE_HEALTH_RUN_MINUTE_UTC),
      )
      if (at.getTime() > from.getTime()) return at
    }
  }
  return from
}
