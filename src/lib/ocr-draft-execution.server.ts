import { parseAtomicOcrDraftResponse } from './ocr-draft-rpc-response'

export type AtomicDraftInput = {
  jobId: string
  supplierId: string
  warehouseId: string
  currency: 'YER' | 'SAR' | 'USD'
  notes?: string | null
}
type Scope = { userId: string; organizationId: string }
type RpcArgs = {
  p_user: string; p_org: string; p_job: string; p_supplier: string
  p_warehouse: string; p_currency: string; p_notes: string | null
}
export async function executeAtomicOcrDraft(
  input: AtomicDraftInput,
  resolveScope: () => Promise<Scope>,
  invokeRpc: (args: RpcArgs) => PromiseLike<{ data: unknown; error: unknown }>,
) {
  try {
    const scope = await resolveScope()
    const { data, error } = await invokeRpc({
      p_user: scope.userId, p_org: scope.organizationId, p_job: input.jobId,
      p_supplier: input.supplierId, p_warehouse: input.warehouseId,
      p_currency: input.currency, p_notes: input.notes ?? null,
    })
    if (error) throw new Error('Atomic draft transaction failed')
    return { ok: true as const, ...parseAtomicOcrDraftResponse(data, input.jobId), skipped: 0 }
  } catch {
    return { ok: false as const, error: 'تعذر إنشاء المسودة الآمنة؛ تحقق من اكتمال الأصناف والصلاحيات والترحيل' }
  }
}

export async function rejectUnapprovedPriceCommit(resolveScope: () => Promise<Scope>): Promise<never> {
  await resolveScope()
  throw new Error('اعتماد الأسعار الرسمية موقوف حتى اكتمال الترحيل الذري والمراجعة المستقلة؛ الاستيراد للمراجعة فقط')
}
