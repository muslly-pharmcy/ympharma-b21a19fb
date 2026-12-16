// Orthographic variants only. Never change strength, infer a substitute or expand to an ingredient.
export function publicCatalogSearchTerms(input: string): string[] {
  const clean = input.normalize('NFKC')
    .replace(/\p{M}|ـ/gu, '')
    .replace(/[^\p{L}\p{N}.\-\s]/gu, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, 100).trim()
  if (!/[\p{L}\p{N}]/u.test(clean)) return []
  const ascii = clean.replace(/[٠-٩۰-۹]/g, (d) =>
    String(d.charCodeAt(0) - (d.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)),
  )
  const plain = ascii.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي')
  // Word-final ة/ه are commonly interchanged when typing product names.
  const taa = plain.replace(/ه(?=\s|$)/g, 'ة')
  const haa = plain.replace(/ة(?=\s|$)/g, 'ه')
  return [...new Set([clean, ascii, plain, plain.replace(/ي$/g, 'ى'), taa, haa])]
}
