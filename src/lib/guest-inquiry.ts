import { cartHydrationReady, publicCartProductEligible } from './cart-review-policy'
import { PHARMACY_WHATSAPP_NUMBER, PHARMACY_WHATSAPP_NUMBERS } from './whatsapp/order-message'

// Guest inquiry draft: product names only. Never quantities-as-orders, prices,
// patient, prescription, phone or address data. Nothing is sent automatically;
// the customer reviews the draft inside WhatsApp and sends it herself.

export const MAX_INQUIRY_NAMES = 20
const MAX_NAME_LENGTH = 80

/**
 * Branch inboxes confirmed by the owner. Empty until a verified per-branch
 * WhatsApp inbox exists in configuration — the UI must not guess a branch.
 */
export const VERIFIED_BRANCH_INBOXES: readonly string[] = []

export const GUEST_INQUIRY_CONTACT = {
  number: PHARMACY_WHATSAPP_NUMBER,
  labelAr: 'رقم واتساب صيدلية المصلي المنشور',
  labelEn: 'Almosly Pharmacy’s published WhatsApp number',
} as const

// Both owner-confirmed customer contacts are pharmacy-wide, not branch inboxes.
export const GUEST_INQUIRY_CONTACTS = {
  primary: { number: PHARMACY_WHATSAPP_NUMBERS[0], labelAr: 'الرقم الأساسي' },
  secondary: { number: PHARMACY_WHATSAPP_NUMBERS[1], labelAr: 'الرقم الإضافي' },
} as const
export type GuestInquiryContact = keyof typeof GUEST_INQUIRY_CONTACTS

export function cleanInquiryName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const name = raw
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}\p{M} .+%/()-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME_LENGTH)
    // Truncation may split a supplementary Unicode letter; avoid URIError.
    .replace(/[\uD800-\uDBFF]$/, '')
    .trim()
  return /[\p{L}\p{N}]/u.test(name) ? name : null
}

export function buildGuestInquiryText(
  names: readonly unknown[],
  branch?: string | null,
): string {
  const clean = [
    ...new Set(
      names.map(cleanInquiryName).filter((n): n is string => n !== null),
    ),
  ].slice(0, MAX_INQUIRY_NAMES)
  const lines = [
    clean.length
      ? 'مرحبًا، أستفسر عن توفر الأصناف التالية:'
      : 'مرحبًا، لدي استفسار عن توفر صنف.',
    ...clean.map((n) => '- ' + n),
  ]
  if (branch && VERIFIED_BRANCH_INBOXES.includes(branch))
    lines.push('الفرع: ' + branch)
  return lines.join('\n')
}

export function guestInquiryUrl(
  names: readonly unknown[],
  branch?: string | null,
  contact: GuestInquiryContact = 'primary',
): string {
  // Runtime values other than the explicit secondary selector stay on the
  // published primary number. Never interpolate a caller-provided recipient.
  const number = contact === 'secondary' ? GUEST_INQUIRY_CONTACTS.secondary.number : GUEST_INQUIRY_CONTACTS.primary.number
  return (
    'https://wa.me/' +
    number +
    '?text=' +
    encodeURIComponent(buildGuestInquiryText(names, branch))
  )
}

type CartProductResult = {
  isSuccess: boolean
  isFetching: boolean
  isError?: boolean
  fetchStatus?: 'fetching' | 'paused' | 'idle'
  data?: { product?: { id: string; requires_prescription?: boolean | null; name_ar?: string | null; status?: string | null; is_public?: boolean | null } | null } | null
}

// Both draft links remain unavailable until every cart row is currently
// verified as the same non-prescription product. Do not pass IDs or quantity.
export function guestCartInquiryNames(
  lines: readonly { productId: string }[],
  results: readonly CartProductResult[],
): string[] | null {
  if (!lines.length || lines.length > MAX_INQUIRY_NAMES || lines.length !== results.length) return null
  const names: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const state = results[i]
    const product = state?.data?.product
    if (!cartHydrationReady(state) || !product || !publicCartProductEligible(lines[i].productId, product)) return null
    const name = cleanInquiryName(product.name_ar)
    if (!name) return null
    names.push(name)
  }
  return names
}
