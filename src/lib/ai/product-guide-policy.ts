export interface PublicGuideProduct {
  id: string
  status: string | null
  is_public: boolean | null
  active_ingredients: unknown
  strength: string | null
  dosage_form: string | null
}

export interface ReviewedGuide {
  productId: string
  ingredient: string
  strength: string
  form: string
  reviewedBy: string
  reviewedOn: string
  sourceUrl: string
  summary: string
  dosage: readonly string[]
  interactions: readonly string[]
  precautions?: readonly string[]
  indications?: readonly string[]
  ingredients?: readonly string[]
}

// These are reference sources, not proof of local market equivalence.
// The reviewer must confirm formulation, route and concentration before adding a record.
const REVIEW_REFERENCE_HOSTS = new Set(['dailymed.nlm.nih.gov', 'www.fda.gov', 'www.ema.europa.eu', 'www.sfda.gov.sa'])

function normalize(value: unknown): string {
  return typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase() : ''
}

function normalizeIngredient(value: unknown): string {
  if (Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string')) {
    return value.map(normalize).join(' | ')
  }
  return normalize(value)
}

function allowedReference(raw: string): boolean {
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' && !url.username && !url.password && !url.port
      && REVIEW_REFERENCE_HOSTS.has(url.hostname) && url.pathname.length > 1
  } catch {
    return false
  }
}

export function resolveReviewedGuide(product: PublicGuideProduct, records: readonly ReviewedGuide[]) {
  if (product.is_public !== true || product.status !== 'approved') return null
  const ingredient = normalizeIngredient(product.active_ingredients)
  const strength = normalize(product.strength)
  const form = normalize(product.dosage_form)
  if (!ingredient || !strength || !form) return null

  const matches = records.filter((record) =>
    record.productId === product.id && normalize(record.ingredient) === ingredient
    && normalize(record.strength) === strength && normalize(record.form) === form
    && Boolean(record.reviewedBy.trim()) && /^\d{4}-\d{2}-\d{2}$/.test(record.reviewedOn)
    && allowedReference(record.sourceUrl) && Boolean(record.summary.trim()),
  )
  // Ambiguous approved entries are held for staff review, not resolved by a model.
  if (matches.length !== 1) return null
  const row = matches[0]!
  return {
    summary: row.summary,
    dosage: [...row.dosage],
    interactions: [...row.interactions],
    precautions: [...(row.precautions ?? [])],
    indications: [...(row.indications ?? [])],
    ingredients: [...(row.ingredients ?? [])],
    reviewedOn: row.reviewedOn,
    sourceUrl: row.sourceUrl,
  }
}
