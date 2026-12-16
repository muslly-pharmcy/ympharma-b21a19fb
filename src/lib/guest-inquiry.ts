import { PHARMACY_WHATSAPP_NUMBER } from './whatsapp/order-message'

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

export function cleanInquiryName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const name = raw
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}\p{M} .+%/()-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME_LENGTH)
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
): string {
  return (
    'https://wa.me/' +
    GUEST_INQUIRY_CONTACT.number +
    '?text=' +
    encodeURIComponent(buildGuestInquiryText(names, branch))
  )
}
