import { createServerFn } from '@tanstack/react-start'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { readCompleteImportRows } from './import-row-pagination'
import { asImportClient } from './import-client-types'

/**
 * SBDMA Import Decision Engine
 *
 * Two-phase, auditable price import:
 *   1) analyzeSbdmaImport → dry run, classifies each row into
 *      matched / new / ambiguous / invalid and stores a job + rows.
 *   2) commitSbdmaImport is blocked pending an independently approved atomic price workflow.
 *
 * Primary key strategy: barcode. Fallback: normalized name + manufacturer
 * (+ optional strength). Anything with multiple candidates is AMBIGUOUS,
 * never a silent merge.
 */

export type SbdmaInputRow = {
  barcode?: string | null
  name_ar?: string | null
  name_en?: string | null
  manufacturer?: string | null
  manufacturer_country?: string | null
  strength?: string | null
  dosage_form?: string | null
  agent_name?: string | null
  sbdma_official_price?: number | null
  requires_prescription?: boolean | null
}

export type ImportDecision = 'matched' | 'new' | 'ambiguous' | 'invalid'

export type ImportJobSummary = {
  id: string
  source_name: string
  status: string
  dry_run: boolean
  total_rows: number
  matched_count: number
  new_count: number
  ambiguous_count: number
  invalid_count: number
  error: string | null
  committed_at: string | null
  created_at: string
}

export type ImportRowDetail = {
  id: string
  row_index: number
  decision: ImportDecision
  payload: SbdmaInputRow
  matched_product_id: string | null
  candidate_ids: string[]
  confidence: number | null
  reason: string | null
  applied: boolean
}

function normalize(s: string | null | undefined): string {
  return (s ?? '')
    .toString()
    .toLowerCase()
    .replace(/[\u064B-\u0652]/g, '') // strip Arabic diacritics
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeRow(r: SbdmaInputRow): SbdmaInputRow {
  return {
    barcode: r.barcode?.toString().trim() || null,
    name_ar: r.name_ar?.toString().trim() || null,
    name_en: r.name_en?.toString().trim() || null,
    manufacturer: r.manufacturer?.toString().trim() || null,
    manufacturer_country: r.manufacturer_country?.toString().trim() || null,
    strength: r.strength?.toString().trim() || null,
    dosage_form: r.dosage_form?.toString().trim() || null,
    agent_name: r.agent_name?.toString().trim() || null,
    sbdma_official_price:
      r.sbdma_official_price != null && Number.isFinite(Number(r.sbdma_official_price))
        ? Number(r.sbdma_official_price)
        : null,
    requires_prescription:
      typeof r.requires_prescription === 'boolean' ? r.requires_prescription : null,
  }
}

// ─── ANALYZE (Dry Run) ─────────────────────────────────────────────────────

export const analyzeSbdmaImport = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown): { source_name: string; rows: SbdmaInputRow[] } => {
    const v = (raw ?? {}) as { source_name?: string; rows?: SbdmaInputRow[] }
    const source_name = (v.source_name ?? '').toString().trim().slice(0, 200) || 'sbdma-upload'
    const rows = Array.isArray(v.rows) ? v.rows : []
    if (rows.length > 5000) throw new Error('الحد الأقصى 5000 صف؛ قسّم الملف دون حذف صفوف')
    if (rows.length === 0) throw new Error('rows required')
    return { source_name, rows }
  })
  .handler(async ({ data, context }): Promise<{ job_id: string; summary: ImportJobSummary }> => {
    const { resolveImportScope } = await import('./import-scope.server')
    const scope = await resolveImportScope(context, 'catalog.write')
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server')

    // Create job
    const { data: job, error: jobErr } = await asImportClient(supabaseAdmin)
      .from('catalog_import_jobs')
      .insert({
        source_name: data.source_name,
        uploaded_by: scope.userId,
        organization_id: scope.organizationId,
        import_kind: 'sbdma',
        dry_run: true,
        status: 'analyzing',
        total_rows: data.rows.length,
      })
      .select('*')
      .single()
    if (jobErr || !job) throw new Error(jobErr?.message ?? 'failed to create job')

    let matched = 0,
      created = 0,
      ambiguous = 0,
      invalid = 0
    const rowInserts: Array<Record<string, unknown>> = []

    for (let i = 0; i < data.rows.length; i++) {
      const raw = normalizeRow(data.rows[i]!)

      // 1) Validity gate
      if (!raw.name_ar || raw.sbdma_official_price == null || raw.sbdma_official_price <= 0) {
        invalid++
        rowInserts.push({
          job_id: job.id,
          row_index: i,
          payload: raw,
          decision: 'invalid',
          reason: 'name_ar و sbdma_official_price مطلوبان',
        })
        continue
      }

      // 2) Barcode-first lookup
      if (raw.barcode) {
        const { data: byBarcode, error: barcodeError } = await context.supabase
          .from('catalog_products').select('id').eq('organization_id', scope.organizationId)
          .eq('barcode', raw.barcode).limit(2)
        if (barcodeError) throw new Error('تعذر مطابقة الباركود')
        const hits = byBarcode ?? []
        if (hits.length === 1) {
          matched++
          rowInserts.push({
            job_id: job.id,
            row_index: i,
            payload: raw,
            decision: 'matched',
            matched_product_id: hits[0]!.id,
            confidence: 1.0,
            reason: 'exact barcode',
          })
          continue
        }
        if (hits.length > 1) {
          ambiguous++
          rowInserts.push({
            job_id: job.id,
            row_index: i,
            payload: raw,
            decision: 'ambiguous',
            candidate_ids: hits.map((h) => h.id),
            confidence: 0.6,
            reason: 'barcode مكرر في الكتالوج — راجع يدوياً',
          })
          continue
        }
        // no barcode hit → fall through to NEW
        created++
        rowInserts.push({
          job_id: job.id,
          row_index: i,
          payload: raw,
          decision: 'new',
          confidence: 0.95,
          reason: 'barcode غير موجود — إنشاء سجل جديد',
        })
        continue
      }

      // 3) Name + manufacturer fallback
      const normName = normalize(raw.name_ar)
      const normMfr = normalize(raw.manufacturer)
      if (normName.length < 3) {
        invalid++
        rowInserts.push({
          job_id: job.id,
          row_index: i,
          payload: raw,
          decision: 'invalid',
          reason: 'الاسم قصير جداً للمطابقة الآمنة',
        })
        continue
      }

      let q = context.supabase
        .from('catalog_products')
        .select('id, name_ar, manufacturer, strength')
        .eq('organization_id', scope.organizationId)
        .ilike('name_ar', `%${raw.name_ar}%`)
        .limit(10)
      if (raw.manufacturer) q = q.ilike('manufacturer', `%${raw.manufacturer}%`)
      const { data: candidates, error: matchError } = await q
      if (matchError) throw new Error('تعذر مطابقة اسم الصنف')
      const filtered = (candidates ?? []).filter((c) => {
        const cn = normalize(c.name_ar)
        const cm = normalize(c.manufacturer)
        const nameOk = cn === normName || cn.includes(normName) || normName.includes(cn)
        const mfrOk = !normMfr || cm === normMfr || cm.includes(normMfr)
        return nameOk && mfrOk
      })

      if (filtered.length === 0) {
        created++
        rowInserts.push({
          job_id: job.id,
          row_index: i,
          payload: raw,
          decision: 'new',
          confidence: 0.7,
          reason: 'لا يوجد تطابق — سيتم إنشاء سجل جديد',
        })
      } else if (filtered.length === 1) {
        matched++
        rowInserts.push({
          job_id: job.id,
          row_index: i,
          payload: raw,
          decision: 'matched',
          matched_product_id: filtered[0]!.id,
          confidence: 0.85,
          reason: 'تطابق اسم + شركة',
        })
      } else {
        ambiguous++
        rowInserts.push({
          job_id: job.id,
          row_index: i,
          payload: raw,
          decision: 'ambiguous',
          candidate_ids: filtered.map((f) => f.id),
          confidence: 0.5,
          reason: `${filtered.length} مرشحين — يحتاج مراجعة يدوية`,
        })
      }
    }

    // Bulk insert rows in chunks (Postgres row limit friendly)
    const CHUNK = 500
    for (let i = 0; i < rowInserts.length; i += CHUNK) {
      const { error } = await supabaseAdmin
        .from('catalog_import_rows')
        .insert(rowInserts.slice(i, i + CHUNK) as never)
      if (error) throw new Error(`row insert failed: ${error.message}`)
    }

    const current = await resolveImportScope(context, 'catalog.write')
    if (current.organizationId !== scope.organizationId) throw new Error('تغيرت مؤسسة الاستيراد')
    const { data: updated, error: updErr } = await asImportClient(supabaseAdmin)
      .from('catalog_import_jobs')
      .update({
        status: 'analyzed',
        matched_count: matched,
        new_count: created,
        ambiguous_count: ambiguous,
        invalid_count: invalid,
      })
      .eq('id', job.id).eq('organization_id', scope.organizationId)
      .eq('uploaded_by', scope.userId).eq('import_kind', 'sbdma').eq('status', 'analyzing')
      .select('*')
      .single()
    if (updErr || !updated) throw new Error(updErr?.message ?? 'failed to finalize job')

    return { job_id: job.id, summary: updated as ImportJobSummary }
  })

// ─── COMMIT ─────────────────────────────────────────────────────────────────

export const commitSbdmaImport = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown): { job_id: string } => {
    const v = (raw ?? {}) as { job_id?: string }
    if (!v.job_id) throw new Error('job_id required')
    return { job_id: v.job_id }
  })
  .handler(async ({ context }): Promise<{ summary: ImportJobSummary }> => {
    const { resolveImportScope } = await import('./import-scope.server')
    const { rejectUnapprovedPriceCommit } = await import('./ocr-draft-execution.server')
    return rejectUnapprovedPriceCommit(() => resolveImportScope(context, 'catalog.write'))
  })

// ─── QUERIES ────────────────────────────────────────────────────────────────

export const listSbdmaImportJobs = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ImportJobSummary[]> => {
    const { resolveImportScope } = await import('./import-scope.server')
    const scope = await resolveImportScope(context, 'catalog.write')
    const { data, error } = await asImportClient(context.supabase).from('catalog_import_jobs').select('*')
      .eq('organization_id', scope.organizationId).eq('uploaded_by', scope.userId).eq('import_kind', 'sbdma')
      .order('created_at', { ascending: false })
      .limit(50)
    if (error) throw new Error(error.message)
    return (data ?? []) as ImportJobSummary[]
  })

export const getSbdmaImportJob = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown): { job_id: string } => {
    const v = (raw ?? {}) as { job_id?: string }
    if (!v.job_id) throw new Error('job_id required')
    return { job_id: v.job_id }
  })
  .handler(
    async ({
      data,
      context,
    }): Promise<{ summary: ImportJobSummary; rows: ImportRowDetail[] }> => {
      const { resolveImportScope } = await import('./import-scope.server')
      const scope = await resolveImportScope(context, 'catalog.write')
      const { data: summary, error: sErr } = await asImportClient(context.supabase)
        .from('catalog_import_jobs').select('*').eq('id', data.job_id)
        .eq('organization_id', scope.organizationId).eq('uploaded_by', scope.userId)
        .eq('import_kind', 'sbdma').single()
      if (sErr || !summary) throw new Error('job not found')
      const rows = await readCompleteImportRows(summary.total_rows, (from, to) => context.supabase
        .from('catalog_import_rows').select('*').eq('job_id', summary.id).order('row_index').range(from, to))
      return {
        summary: summary as ImportJobSummary,
        rows: (rows ?? []) as unknown as ImportRowDetail[],
      }
    },
  )
