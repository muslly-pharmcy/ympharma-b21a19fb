import { createElement } from 'react'
import type { AiHealthSummary } from '@/lib/ai/observability.server'

export function LegacyAiHealthNotice({data, isLoading, isError}: {
  data?: AiHealthSummary
  isLoading: boolean
  isError: boolean
}) {
  const message = isLoading ? 'جارٍ التحقق من حالة الرصد…'
    : isError || data?.disposition !== 'held_unverified_scope' ? 'تعذّر التحقق من بيانات صحة الذكاء.'
    : 'عرض المؤشرات متوقف مؤقتًا حتى التحقق من عزل بيانات المنشآت والفروع. لا تتوفر أرقام موثقة للاستهلاك أو الأعطال أو حالة المزوّدين.'
  return createElement('p', {role:'status',className:'text-sm text-slate-200'}, message)
}
