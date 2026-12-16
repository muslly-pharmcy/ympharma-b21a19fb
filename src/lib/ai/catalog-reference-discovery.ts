import referenceFile from './data/product-reference-aliases.json'
import { publicCatalogSearchTerms } from '@/lib/public-catalog-search'

export interface ReferenceAlias {
  productId: string
  catalogArabic: string
  catalogEnglish: string
  referenceTitle: string
}

export interface CurrentPublicName {
  id: string
  name_ar: string | null
  name_en: string | null
}

const idShape = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const readAliases: ReferenceAlias[] = referenceFile.mode === 'discovery_only'
  ? referenceFile.rows.flatMap((row) => {
      const [productId, catalogArabic, catalogEnglish, referenceTitle] = row
      return row.length === 4 && productId && idShape.test(productId) && catalogArabic && referenceTitle
        ? [{ productId, catalogArabic, catalogEnglish: catalogEnglish ?? '', referenceTitle }]
        : []
    })
  : []

function nameKeys(word: string): string[] {
  return publicCatalogSearchTerms(word).map((key) => key.toLowerCase())
}

function buildIndex(records: readonly ReferenceAlias[]) {
  const index = new Map<string, ReferenceAlias[]>()
  for (const row of records) {
    const keys = new Set([row.catalogArabic, row.catalogEnglish, row.referenceTitle].flatMap(nameKeys))
    for (const key of keys) {
      const matches = index.get(key) ?? []
      matches.push(row)
      index.set(key, matches)
    }
  }
  return index
}
// Quarantine the imported snapshot until each association passes pack review.
const reviewedReferenceIds: ReadonlySet<string> = new Set()
const publicIndex = buildIndex(readAliases.filter((row) => reviewedReferenceIds.has(row.productId)))

export function findReferenceAliases(query: string, fixture?: readonly ReferenceAlias[]): ReferenceAlias[] {
  const index = fixture ? buildIndex(fixture) : publicIndex
  const candidates = new Map<string, ReferenceAlias>()
  for (const term of nameKeys(query)) {
    if (term.length < 4) continue
    for (const row of index.get(term) ?? []) {
      candidates.set(row.productId, row)
      if (candidates.size >= 12) return [...candidates.values()]
    }
  }
  return [...candidates.values()]
}

/** Join to current RLS-scoped, approved public catalogue rows. Never approve a match. */
export function attachCurrentNameCandidates(aliases: readonly ReferenceAlias[], visible: readonly CurrentPublicName[]) {
  const current = new Map(visible.map((row) => [row.id, row]))
  return aliases.flatMap((alias) => {
    const row = current.get(alias.productId)
    // If the imported card has been renamed, require re-screening this old alias.
    if (!row || row.name_ar !== alias.catalogArabic || (row.name_en ?? '') !== alias.catalogEnglish) return []
    return [{
      productId: row.id,
      catalogName: row.name_ar,
      candidateReferenceName: alias.referenceTitle,
      source: 'SFDA human drugs open-data snapshot 2023',
      guidePath: '/product/' + row.id + '#medication-guide',
      status: 'discovery_only' as const,
      clinicalVerified: false as const,
    }]
  })
}
