const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const allowedHosts = new Set(['muslly.com', 'www.muslly.com', 'ympharma.lovable.app'])

/** An explicit public product selection, never a product guessed from a name. */
export function explicitGuideProductId(value: string): string | null {
  const input = value.trim()
  if (input.length > 200) return null
  if (idPattern.test(input)) return input.toLowerCase()
  if (!input.startsWith('/product/') && !input.toLowerCase().startsWith('https://')) return null
  try {
    const url = new URL(input, 'https://muslly.com')
    if (url.protocol !== 'https:' || !allowedHosts.has(url.hostname) ||
      url.username || url.password || url.port || url.search ||
      (url.hash && url.hash !== '#medication-guide')) return null
    const match = /^\/product\/([^/]+)\/?$/.exec(url.pathname)
    return match && idPattern.test(match[1] ?? '') ? match[1]!.toLowerCase() : null
  } catch {
    return null
  }
}
