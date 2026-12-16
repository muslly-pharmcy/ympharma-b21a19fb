import { publicCatalogSearchTerms } from '@/lib/public-catalog-search'

const digit = /[٠-٩۰-۹]/g
function asciiDigits(value: string) {
  return value.replace(digit, (d) => String(d.charCodeAt(0) - (d.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)))
}

// Do not let a decimal query fall back to the ordinary punctuation sanitizer.
// Preserve only a dot between digits, and quote the allowlisted PostgREST value.
// See https://docs.postgrest.org/en/stable/references/api/url_grammar.html
export function decimalPublicProductLookup(query: string) {
  const normalized = asciiDigits(query.normalize('NFKC')).replace(/٫/g, '.')
  const strengths = normalized.match(/\d+\.\d+/g)
  if (!strengths?.length) return null
  const clean = normalized.replace(/(?<!\d)\.|\.(?!\d)/g, ' ')
  const terms = publicCatalogSearchTerms(clean)
    .filter((value) => /^[\p{L}\p{N}.\- ]+$/u.test(value))
    .filter((value) => strengths.every((strength) => value.match(/\d+\.\d+/g)?.includes(strength)))
  const variants = new Set(terms.flatMap((term) => [term, ...[0x0660, 0x06f0].flatMap((start) => {
    const localized = term.replace(/[0-9]/g, (d) => String.fromCharCode(start + Number(d)))
    return [localized, localized.replace(/\./g, '٫')]
  })]))
  return {
    filters: [...variants].slice(0, 25).flatMap((value) =>
      ['name_ar', 'name_en'].map((column) => column + '.ilike."%' + value + '%"'),
    ),
    // Reject a longer decimal such as 2.50 or 2.55 returned by a contains filter.
    accepts(names: Array<string | null>) {
      return names.some((name) => {
        const numbers: readonly string[] = asciiDigits(name ?? '').replace(/٫/g, '.').match(/\d+(?:\.\d+)?/g) ?? []
        return strengths.every((strength) => numbers.includes(strength))
      })
    },
  }
}
