import { createServerFn } from '@tanstack/react-start'
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { Database, Json } from '@/integrations/supabase/types'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'

type Batch = { id: string; organization_id: string; source_url: string; source_sha256: string; source_retrieved_on: string; expected_rows: number; state: 'loading' | 'review_ready'; created_at: string; sealed_at: string | null }
type RefRow = { batch_id: string; organization_id: string; source_id: number; name: string; scientific_name: string | null; manufacturer: string | null; concentration: string | null; packaging: string | null; agent_name: string | null; source_item_code: string | null; reference_price_yer: number | null; price_status: 'available_reference' | 'missing_or_nonpositive' | 'conflict'; decision: 'invalid_name' | 'new_reference_only' | 'review_name_or_conflicting_fields' | 'exact_reference_fields_review'; candidates_count: number; raw_source: Json; verified_identity: boolean; auto_publish: boolean }
type ReadTable<R> = { Row: R; Insert: never; Update: never; Relationships: [] }
type ReviewDatabase = Omit<Database,'public'> & { public: Omit<Database['public'],'Tables'> & { Tables: Database['public']['Tables'] & {
  guide_reference_import_batches: ReadTable<Batch>
  guide_reference_import_rows: ReadTable<RefRow>
} } }

const input = z.object({
  search: z.string().trim().max(100).default(''),
  field: z.enum(['name','scientific_name','manufacturer','agent_name','source_item_code']).default('name'),
  availability: z.enum(['all','available_reference','missing_or_nonpositive','conflict']).default('all'),
  page: z.number().int().min(1).max(1000).default(1),
}).strict()

export async function requireGuideReferenceScope(supabase: SupabaseClient<Database>, userId: string) {
  const { getActorFromSupabase, requirePermission } = await import('./session.server')
  const actor = await getActorFromSupabase(supabase, userId)
  requirePermission(actor, 'catalog.read')
  if (!['owner','admin','manager'].includes(actor.orgRole)) throw new Error('صلاحية مراجعة كتالوج المؤسسة مطلوبة')
  return actor.organizationId
}

export const readGuideReferenceReview = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => input.parse(raw))
  .handler(async ({ data, context }) => {
    const organizationId = await requireGuideReferenceScope(context.supabase, context.userId)
    // Caller-scoped RLS, never use service-role credentials or caller-supplied org/batch.
    const client = context.supabase as unknown as SupabaseClient<ReviewDatabase>
    const { data: batch, error: batchError } = await client.from('guide_reference_import_batches')
      .select('id,source_retrieved_on,expected_rows,sealed_at')
      .eq('organization_id', organizationId).eq('state','review_ready')
      .order('sealed_at',{ascending:false}).limit(1).maybeSingle()
    if (batchError) throw new Error('تعذر تحميل دفعة الدليل المعتمدة للمراجعة')
    if (!batch) return { batch: null, rows: [], count: 0, page: data.page, pageSize: 50 }
    let query = client.from('guide_reference_import_rows')
      .select('source_id,name,scientific_name,manufacturer,concentration,packaging,agent_name,source_item_code,reference_price_yer,price_status,decision,candidates_count',{count:'exact'})
      .eq('organization_id',organizationId).eq('batch_id',batch.id)
    if (data.availability !== 'all') query = query.eq('price_status',data.availability)
    // Literal search only, no PostgREST OR grammar assembled from untrusted input.
    if (data.search) query = query.ilike(data.field, '%' + data.search.replace(/[\\%_]/g, '\\$&') + '%')
    const { data: rows, count, error } = await query.order('source_id',{ascending:true}).range((data.page-1)*50,data.page*50-1)
    if (error || count == null) throw new Error('تعذر قراءة مراجع الدليل')
    return { batch, rows: rows ?? [], count, page: data.page, pageSize: 50 }
  })
