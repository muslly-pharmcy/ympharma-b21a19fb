// Clinical engine — orchestrates every adapter against a single (patient, drugs) input.
// Advisory: results are surfaced to the UI but never block business writes.

import type { ClinicalCategory, ClinicalCheckInput, ClinicalWarning, DrugKnowledgeProvider } from '@/domain/clinical/types'
import { getProvider } from './registry.server'

export interface ClinicalCheckResult {
  providerId: string
  providerName: string
  warnings: ClinicalWarning[]
  ranAt: string
  status: 'complete' | 'incomplete'
  notEvaluated: ClinicalCategory[]
}

export async function runClinicalCheck(
  input: ClinicalCheckInput,
  providerId?: string,
): Promise<ClinicalCheckResult> {
  const provider: DrugKnowledgeProvider = getProvider(providerId ?? process.env.CLINICAL_PROVIDER)

  const categories: ClinicalCategory[] = [
    'allergy', 'interaction', 'dose', 'contraindication', 'pregnancy', 'renal', 'hepatic',
  ]
  // Schedule each adapter independently, including providers that throw synchronously.
  const results = await Promise.allSettled(categories.map(category =>
    Promise.resolve().then(() => provider[category].check(input)),
  ))

  const warnings: ClinicalWarning[] = []
  const notEvaluated: ClinicalCategory[] = []
  results.forEach((result, index) => {
    if (result.status === 'fulfilled' && Array.isArray(result.value)) warnings.push(...result.value)
    else notEvaluated.push(categories[index])
  })
  const incomplete = notEvaluated.length > 0
  if (incomplete) warnings.push({
    category: 'interaction', severity: 'high', code: 'clinical-check-incomplete',
    message: 'تعذّر إكمال بعض الفحوص الدوائية. لا تعتبر غياب التحذيرات تأكيدًا للأمان؛ راجع الصيدلي.',
    source: provider.id,
  })

  const rank: Record<ClinicalWarning['severity'], number> = {
    critical: 0, high: 1, moderate: 2, low: 3, info: 4,
  }
  warnings.sort((a, b) => rank[a.severity] - rank[b.severity])

  return {
    providerId: provider.id,
    providerName: provider.displayName,
    warnings,
    ranAt: new Date().toISOString(),
    status: incomplete ? 'incomplete' : 'complete',
    notEvaluated,
  }
}
