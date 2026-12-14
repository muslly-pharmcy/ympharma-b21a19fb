import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { readCompleteImportRows } from './import-row-pagination'
import { asImportClient } from './import-client-types'

export interface InvoiceJobRow {
  id: string
  row_index: number
  decision: string
  reason: string | null
  matched_product_id: string | null
  name: string
  quantity: number | null
  unit_cost: number | null
  expiry_date: string | null
  batch_no: string | null
}

/** Rows extracted by the invoice OCR job, shaped for the review table. */
export const listInvoiceJobRows = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => z.object({ jobId: z.string().uuid() }).parse(raw))
  .handler(async ({ data, context }): Promise<InvoiceJobRow[]> => {
    const { resolveImportScope } = await import('./import-scope.server')
    const scope = await resolveImportScope(context, 'ocr.purchase.draft')
    const { data: job, error: jobError } = await asImportClient(context.supabase)
      .from('catalog_import_jobs')
      .select('id, total_rows')
      .eq('id', data.jobId)
      .eq('uploaded_by', scope.userId)
      .eq('organization_id', scope.organizationId)
      .eq('import_kind', 'invoice_ocr')
      .eq('status', 'analyzed')
      .maybeSingle()
    if (jobError || !job) throw new Error('الفاتورة غير موجودة أو ليست ضمن حسابك')
    const rows = await readCompleteImportRows(job.total_rows, (from, to) => context.supabase
      .from('catalog_import_rows')
      .select('id, row_index, decision, reason, matched_product_id, payload')
      .eq('job_id', job.id).order('row_index').range(from, to))

    return rows.map((r) => {
      const row = r as {
        id: string
        row_index: number
        decision: string
        reason: string | null
        matched_product_id: string | null
        payload: Record<string, unknown> | null
      }
      const p = row.payload ?? {}
      const num = (v: unknown): number | null =>
        typeof v === 'number' && Number.isFinite(v) ? v : null
      const str = (v: unknown): string | null => (typeof v === 'string' ? v : null)
      return {
        id: row.id,
        row_index: row.row_index,
        decision: row.decision,
        reason: row.reason,
        matched_product_id: row.matched_product_id,
        name: str(p['name_ar']) ?? '—',
        quantity: num(p['_quantity']),
        unit_cost: num(p['_unit_cost']),
        expiry_date: str(p['_expiry_date']),
        batch_no: str(p['_batch_no']),
      }
    })
  })

const draftInput = z.object({
  jobId: z.string().uuid(),
  supplierId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  currency: z.enum(['YER', 'SAR', 'USD']),
  notes: z.string().max(2000).optional().nullable(),
})

export interface DraftPoResult {
  ok: boolean
  poId?: string
  code?: string
  linesCreated?: number
  skipped?: number
  reused?: boolean
  error?: string
}

/**
 * Turns the matched rows of an OCR invoice job into a draft purchase order
 * for one-click pharmacist verification. All rows must be matched and complete; the database rejects incomplete drafts.
 */
export const createDraftPoFromInvoice = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => draftInput.parse(raw))
  .handler(async ({ data, context }): Promise<DraftPoResult> => {
    const { executeAtomicOcrDraft } = await import('./ocr-draft-execution.server')
    const { resolveImportScope } = await import('./import-scope.server')
    return executeAtomicOcrDraft(
      data,
      () => resolveImportScope(context, 'ocr.purchase.draft'),
      async (args) => {
        const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
        return asImportClient(supabaseAdmin).rpc('create_ocr_purchase_draft_candidate', args)
      },
    )
  })
