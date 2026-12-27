export interface PublicGuideProduct {
  id: string
  status: string | null
  is_public: boolean | null
  active_ingredients: unknown
  strength: string | null
  dosage_form: string | null
  manufacturer: string | null
  barcode: string | null
}

export interface CompendialReference {
  standard: 'WHO_PH_INT' | 'USP_NF'
  edition: string
  monograph: string
  url: string
}

export interface ReviewedGuide {
  productId: string
  ingredient: string
  strength: string
  form: string
  manufacturer: string
  barcode?: string
  reviewedBy: string
  reviewedOn: string
  marketEvidence: { market: 'YE'; localLeafletMatched: true; evidenceId: string }
  sourceUrl: string
  compendialReference?: CompendialReference
  summary: string
  dosage: readonly string[]
  interactions: readonly string[]
  precautions?: readonly string[]
  indications?: readonly string[]
  ingredients?: readonly string[]
}

// These are reference sources, not proof of local market equivalence.
// The reviewer must confirm formulation, route and concentration before adding a record.
const REVIEW_REFERENCE_HOSTS = new Set([
  'dailymed.nlm.nih.gov', 'www.dailymed.nlm.nih.gov', 'www.fda.gov', 'www.accessdata.fda.gov',
  'www.ema.europa.eu', 'www.sfda.gov.sa', 'sfda.gov.sa', 'sdi.sfda.gov.sa',
])

function normalize(value: unknown): string {
  return typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase() : ''
}

function normalizeIngredient(value: unknown): string {
  if (Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string')) {
    const parts = value.map(normalize)
    if (parts.some((part) => !part || part.includes('|')) || new Set(parts).size !== parts.length) return ''
    return parts.join(' | ')
  }
  return normalize(value)
}

function normalizeBarcode(value: string | null | undefined): string | null {
  if (!value) return null
  const code = value.normalize('NFKC').trim()
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))
  return /^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(code) ? code : null
}

function validReviewDate(raw: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false
  const parsed = new Date(raw + 'T00:00:00Z')
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === raw
    && raw <= new Date().toISOString().slice(0, 10)
}

function allowedReference(raw: string): boolean {
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' || url.username || url.password || url.port
      || !REVIEW_REFERENCE_HOSTS.has(url.hostname) || url.pathname.length <= 1) return false
    const hasIdentifier = (key: string) =>
      url.searchParams.getAll(key).length === 1 && Boolean(url.searchParams.get(key)?.trim())
    if (url.hostname === 'dailymed.nlm.nih.gov' || url.hostname === 'www.dailymed.nlm.nih.gov') {
      return url.pathname.toLowerCase() === '/dailymed/druginfo.cfm' && hasIdentifier('setid')
    }
    if (url.hostname === 'sdi.sfda.gov.sa') {
      return url.pathname.toLowerCase() === '/home/result' && hasIdentifier('drugId')
    }
    if (url.hostname === 'sfda.gov.sa' || url.hostname === 'www.sfda.gov.sa') {
      return /^\/(ar|en)\/details_data$/.test(url.pathname) && hasIdentifier('id')
    }
    // FDA/EMA references still require the local pharmacist's label-level check.
    return true
  } catch {
    return false
  }
}

function reviewedCompendialReference(ref: CompendialReference | undefined) {
  if (!ref?.edition.trim() || !ref.monograph.trim()) return null
  try {
    const url = new URL(ref.url)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    const who = ref.standard === 'WHO_PH_INT' &&
      ((url.hostname === 'digicollections.net' && url.pathname.startsWith('/phint/')) ||
        (url.hostname === 'www.who.int' && url.pathname.includes('/international-pharmacopoeia')))
    const usp = ref.standard === 'USP_NF' && url.hostname === 'doi.usp.org' && url.pathname.startsWith('/USPNF/')
    if (!who && !usp) return null
    return { standard: ref.standard, edition: ref.edition, monograph: ref.monograph, url: url.href }
  } catch {
    return null
  }
}

export function resolveReviewedGuide(product: PublicGuideProduct, records: readonly ReviewedGuide[]) {
  if (product.is_public !== true || product.status !== 'approved') return null
  const ingredient = normalizeIngredient(product.active_ingredients)
  const strength = normalize(product.strength)
  const form = normalize(product.dosage_form)
  const manufacturer = normalize(product.manufacturer)
  const productBarcode = normalizeBarcode(product.barcode)
  if (!ingredient || !strength || !form || !manufacturer || (normalize(product.barcode) && !productBarcode)) return null

  const matches = records.filter((record) =>
    record.productId === product.id && normalize(record.ingredient) === ingredient
    && normalize(record.strength) === strength && normalize(record.form) === form
    && normalize(record.manufacturer) === manufacturer
    && (!normalize(record.barcode) || normalizeBarcode(record.barcode) !== null)
    && normalizeBarcode(record.barcode) === productBarcode
    && Boolean(record.reviewedBy.trim()) && validReviewDate(record.reviewedOn)
    && record.marketEvidence?.market === 'YE' && record.marketEvidence.localLeafletMatched === true
    && Boolean(record.marketEvidence.evidenceId?.trim()) && allowedReference(record.sourceUrl) && Boolean(record.summary.trim()),
  )
  // Ambiguous approved entries are held for staff review, not resolved by a model.
  if (matches.length !== 1) return null
  const row = matches[0]!
  return {
    summary: row.summary,
    activeIngredient: row.ingredient.trim(),
    dosage: [...row.dosage],
    interactions: [...row.interactions],
    precautions: [...(row.precautions ?? [])],
    indications: [...(row.indications ?? [])],
    ingredients: [...(row.ingredients ?? [])],
    reviewedOn: row.reviewedOn,
    sourceUrl: row.sourceUrl,
    compendialReference: reviewedCompendialReference(row.compendialReference),
  }
}
