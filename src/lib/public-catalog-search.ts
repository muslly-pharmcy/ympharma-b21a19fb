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


// Explicit simple strengths are catalogue filters, not therapeutic equivalence.
// No unit conversion, no widening 50 to 500, and no conversion of compound strengths.
type SearchPlan = { kind: 'empty' } | { kind: 'barcode'; value: string } | { kind: 'filter'; expression: string }

const latinDigits = (s: string) => s.replace(/[٠-٩۰-۹]/g, d =>
  String(d.charCodeAt(0) - (d.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)),
)
const orthographicNumber = (s: string, zero: number) =>
  s.replace(/[0-9]/g, d => String.fromCharCode(zero + Number(d))).replace('.', '٫')

const UNIT_ALIASES: Readonly<Record<string, readonly string[]>> = {
  mg: ['mg', 'ملغ', 'مجم'],
  mcg: ['mcg', 'μg', 'ميكروغرام'],
  g: ['g', 'غ', 'جم'],
  ml: ['ml', 'مل'],
  iu: ['iu', 'وحدة دولية'],
}
function nameFilter(terms: string[], fields: readonly string[]) {
  return terms.flatMap(term => fields.map(field => field + '.ilike.%' + term + '%')).join(',')
}
export function publicCatalogSearchPlan(input: string): SearchPlan {
  const raw = input.normalize('NFKC').trim()
  const normalized = latinDigits(raw).replace(/(\d)٫(?=\d)/g, '$1.')
  if (/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(normalized)) {
    return { kind: 'barcode', value: normalized }
  }
  // An explicit unit following a single number at the end is the only
  // form interpreted as a strength. Dosing fractions and combinations stay
  // ordinary literal searches; never infer a comparable medicine.
  const match = /^(?:([^/+]*?)\s+)?(\d+(?:\.\d+)?)\s*(mg|mcg|μg|g|ml|iu|ملغ|مجم|ميكروغرام|غ|جم|مل|وحدة دولية)$/iu.exec(normalized)
  // A numeric or sign-separated prefix makes the search intent ambiguous.
  // Keep it as literal text rather than selecting a single strength.
  if (match && !/[\/+,٪%]/.test(raw) && !(match[1] && (/\p{N}/u.test(match[1]) || /[-−]\s*$/.test(match[1])))) {
    const [, name = '', value, unit] = match
    const aliases = Object.values(UNIT_ALIASES).find(group => group.includes(unit.toLowerCase()))
    // Each variant is exact spelling of the same stated value and unit.
    // Whitespace and decimal glyph variants only; no numeric conversion.
    if (aliases && value.length <= 24 && !/\d[.٫,]\s*$/.test(name)) {
      const values = [...new Set([value, value.replace('.', '٫'), orthographicNumber(value, 0x0660), orthographicNumber(value, 0x06f0)])]
      const strengths = [...new Set(values.flatMap(v => aliases.flatMap(u => [v + u, v + ' ' + u])))]
        .map(v => 'strength.ilike.' + v).join(',')
      const names = publicCatalogSearchTerms(name)
      if (!name.trim()) return { kind: 'filter', expression: strengths }
      if (!names.length) return { kind: 'empty' }
      const namesFilter = nameFilter(names, ['name_ar', 'name_en', 'generic_name', 'brand'])
      return { kind: 'filter', expression: 'and(or(' + namesFilter + '),or(' + strengths + '))' }
    }
  }
  const terms = publicCatalogSearchTerms(input)
  return terms.length
    ? { kind: 'filter', expression: nameFilter(terms, ['name_ar', 'name_en', 'generic_name', 'brand', 'barcode']) }
    : { kind: 'empty' }
}
