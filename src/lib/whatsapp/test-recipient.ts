import { normalizePhone, toAsciiDigits } from '@/lib/auth/phone'

function normalizeTestRecipient(raw: string): string | null {
  const value = toAsciiDigits(raw).trim()
  if (!/^\+?[0-9 ()\-.]+$/.test(value)) return null
  const digits = value.replace(/\D/g, '')
  // Preserve legacy explicit Yemen international digits; never prepend a second country code.
  if (!value.startsWith('+') && !/^967\d{9}$/.test(digits)) return null
  const canonical = !value.startsWith('+') && /^967\d{9}$/.test(digits)
    ? '+' + digits
    : normalizePhone(value)
  return canonical && /^\+[1-9]\d{7,14}$/.test(canonical) ? canonical : null
}

/** Resolve an exact canonical international recipient from the server-configured test allowlist. */
export function resolveWhatsAppTestRecipient(
  phone: string,
  configuredRecipients: string,
): string | null {
  const recipient = normalizeTestRecipient(phone)
  if (!recipient) return null
  const allowed = configuredRecipients.split(/[,;\n]/).map(normalizeTestRecipient).filter(Boolean)
  return allowed.includes(recipient) ? recipient : null
}
