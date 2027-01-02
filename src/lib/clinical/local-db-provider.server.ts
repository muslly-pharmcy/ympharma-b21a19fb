// Local knowledge provider — grounds clinical warnings in the project's own
// curated tables (`medical_entities`, `drug_interactions`, patient allergies)
// instead of inventing rules. Server-only: uses the admin client for lookups
// after the caller has already been authorized upstream.

import type {
  ClinicalCheckInput,
  ClinicalSeverity,
  ClinicalWarning,
  DrugKnowledgeProvider,
} from '@/domain/clinical/types'

const unavailable = { async check(): Promise<never> { throw new Error('CLINICAL_NOT_EVALUATED') } }

/** drug_interactions.severity -> ClinicalSeverity */
const SEVERITY_MAP: Record<string, ClinicalSeverity> = {
  contraindicated: 'critical',
  major: 'high',
  moderate: 'moderate',
  minor: 'low',
}

export function normalizeName(value: string): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

interface EntityRow {
  id: string
  name_ar: string | null
  name_en: string | null
}

interface InteractionRow {
  drug_a_id: string
  drug_b_id: string
  severity: string
  mechanism: string | null
  clinical_effect_ar: string | null
  recommendation_ar: string | null
  evidence_source: string | null
}

/** Resolve prescribed drug names to curated medical_entities ids. */
async function resolveEntities(
  names: string[],
): Promise<Map<string, { entityId: string; label: string }>> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
  const resolved = new Map<string, { entityId: string; label: string }>()
  if (names.length === 0) return resolved

  const { data, error, count } = await supabaseAdmin
    .from('medical_entities')
    .select('id, name_ar, name_en', { count: 'exact' })
    .eq('entity_type', 'drug')
    .limit(5000)

  if (error) throw new Error('CLINICAL_KNOWLEDGE_UNAVAILABLE')

  const rows = (data ?? []) as EntityRow[]
  if (count === null || count === undefined || count !== rows.length) throw new Error('CLINICAL_KNOWLEDGE_INCOMPLETE')
  const index = new Map<string, { entityId: string; label: string }>()
  const ambiguous = new Set<string>()
  for (const row of rows) {
    const label = row.name_ar || row.name_en || ''
    for (const candidate of [row.name_ar, row.name_en]) {
      if (!candidate) continue
      const normalized = normalizeName(candidate)
      if (!normalized) continue
      const previous = index.get(normalized)
      if (previous && previous.entityId !== row.id) ambiguous.add(normalized)
      index.set(normalized, { entityId: row.id, label })
    }
  }

  for (const name of names) {
    const key = normalizeName(name)
    // Unique exact aliases only, for public and internal callers alike.
    // Unknown or ambiguous text is never treated as an identified drug.
    if (!key || ambiguous.has(key)) continue
    const direct = index.get(key)
    if (direct) resolved.set(name, direct)
  }

  return resolved
}

async function interactionCheck(input: ClinicalCheckInput, exactPublic = false): Promise<ClinicalWarning[]> {
  const drugs = input.drugs.filter((d) => d.name?.trim())
  if (drugs.length !== input.drugs.length) throw new Error('CLINICAL_INGREDIENT_NOT_RECOGNIZED')
  if (drugs.length < 2) {
    if (exactPublic) throw new Error('CLINICAL_DISTINCT_INGREDIENTS_REQUIRED')
    return []
  }

  const resolved = await resolveEntities(drugs.map((d) => d.name))
  if (drugs.some((drug) => !resolved.has(drug.name))) throw new Error('CLINICAL_INGREDIENT_NOT_RECOGNIZED')

  const byEntity = new Map<string, { itemIds: string[]; label: string }>()
  for (const drug of drugs) {
    const hit = resolved.get(drug.name)
    if (!hit) continue
    const bucket = byEntity.get(hit.entityId) ?? { itemIds: [], label: hit.label }
    bucket.itemIds.push(drug.itemId)
    byEntity.set(hit.entityId, bucket)
  }

  const ids = Array.from(byEntity.keys())
  if (exactPublic && ids.length !== drugs.length) throw new Error('CLINICAL_DISTINCT_INGREDIENTS_REQUIRED')
  if (ids.length < 2) return []

  const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
  const { data, error, count } = await supabaseAdmin
    .from('drug_interactions')
    .select('drug_a_id, drug_b_id, severity, mechanism, clinical_effect_ar, recommendation_ar, evidence_source', { count: 'exact' })
    .in('drug_a_id', ids)
    .in('drug_b_id', ids)

  if (error) throw new Error('CLINICAL_KNOWLEDGE_UNAVAILABLE')

  const rows = (data ?? []) as InteractionRow[]
  if (count === null || count === undefined || count !== rows.length) throw new Error('CLINICAL_KNOWLEDGE_INCOMPLETE')
  const warnings: ClinicalWarning[] = []
  for (const raw of rows) {
    const a = byEntity.get(raw.drug_a_id)
    const b = byEntity.get(raw.drug_b_id)
    if (!a || !b) continue

    const severity = SEVERITY_MAP[raw.severity] ?? 'moderate'
    const effect = raw.clinical_effect_ar ?? raw.mechanism ?? 'تداخل دوائي محتمل'
    const advice = !exactPublic && raw.recommendation_ar ? ` — التوصية: ${raw.recommendation_ar}` : ''

    warnings.push({
      category: 'interaction',
      severity,
      code: `local-di:${raw.drug_a_id}:${raw.drug_b_id}`,
      message: `تداخل بين «${a.label}» و«${b.label}»: ${effect}${advice}`,
      subjectItemIds: [...a.itemIds, ...b.itemIds],
      source: 'local-db',
      evidenceUrl: null,
    })
  }

  // Stable display independent of database response ordering.
  const severityRank: Record<ClinicalSeverity, number> = { critical: 0, high: 1, moderate: 2, low: 3, info: 4 }
  warnings.sort((a, b) => severityRank[a.severity] - severityRank[b.severity] || a.code.localeCompare(b.code) || a.message.localeCompare(b.message))
  return warnings
}

/** Public tool requires unique exact aliases and never relays treatment instructions. */
export function checkPublicInteractions(input: ClinicalCheckInput): Promise<ClinicalWarning[]> {
  return interactionCheck(input, true)
}

async function allergyCheck(input: ClinicalCheckInput): Promise<ClinicalWarning[]> {
  const allergies = input.patient.knownAllergies
    .map((a) => normalizeName(a.substance))
    .filter(Boolean)
  if (allergies.length === 0) return []

  const warnings: ClinicalWarning[] = []
  for (const drug of input.drugs) {
    const name = normalizeName(drug.name)
    if (!name) continue
    const hit = allergies.find((a) => name.includes(a) || a.includes(name))
    if (!hit) continue
    warnings.push({
      category: 'allergy',
      severity: 'critical',
      code: `local-allergy:${hit}`,
      message: `المريض لديه حساسية مسجّلة تجاه «${hit}» وهي مطابقة للدواء «${drug.name}».`,
      subjectItemIds: [drug.itemId],
      source: 'local-db',
      evidenceUrl: null,
    })
  }
  return warnings
}

export const localDbProvider: DrugKnowledgeProvider = {
  id: 'local-db',
  displayName: 'قاعدة المعرفة الدوائية المحلية',
  allergy: { check: allergyCheck },
  interaction: { check: interactionCheck },
  dose: unavailable,
  contraindication: unavailable,
  pregnancy: unavailable,
  renal: unavailable,
  hepatic: unavailable,
}
