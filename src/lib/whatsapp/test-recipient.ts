/** Resolve an exact recipient from the server-configured test allowlist. */
export function resolveWhatsAppTestRecipient(
  phone: string,
  configuredRecipients: string,
): string | null {
  const normalize = (value: string) => value.replace(/\D/g, '')
  const recipient = normalize(phone)
  if (!recipient) return null
  const allowed = configuredRecipients.split(/[,;\n]/).map(normalize).filter(Boolean)
  return allowed.includes(recipient) ? recipient : null
}