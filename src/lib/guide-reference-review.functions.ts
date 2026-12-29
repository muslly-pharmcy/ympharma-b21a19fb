import { createMiddleware, createServerFn } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { decisionStates, referencePriceStates, reviewSummary, GuideReferenceIntegrityError } from './guide-reference-review-summary'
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
  decision: z.enum(['all',...decisionStates]).default('all'),
  page: z.number().int().min(1).max(1000).default(1),
}).strict()

// Run before the authentication gate, including failed authorization responses.
const guideReviewNoStore = createMiddleware({type:'function'}).server(async ({ next }) => {
  setResponseHeader('Cache-Control', 'private, no-store')
  return next()
})

export async function requireGuideReferenceScope(supabase: SupabaseClient<Database>, userId: string) {
  const { getActorFromSupabase, requirePermission } = await import('./session.server')
  const actor = await getActorFromSupabase(supabase, userId)
  requirePermission(actor, 'catalog.read')
  if (typeof actor.organizationId!=='string' || !actor.organizationId.trim()) throw new Error('نطاق المؤسسة غير صالح للمراجعة')
  if (!['owner','admin','manager'].includes(actor.orgRole)) throw new Error('صلاحية مراجعة كتالوج المؤسسة مطلوبة')
  // Recheck the database permission, not only the application's static role matrix.
  const { data: allowed, error } = await supabase.rpc('has_org_permission', {
    _user_id:userId, _org_id:actor.organizationId, _permission:'catalog.read',
  })
  if (error || allowed !== true) throw new Error('تعذر التحقق من صلاحية قراءة الكتالوج')
  const bytes = new TextEncoder().encode(JSON.stringify([actor.userId,actor.organizationId,actor.orgRole,actor.branchId]))
  const scopeKey = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b=>b.toString(16).padStart(2,'0')).join('')
  return { organizationId:actor.organizationId, scopeKey }
}

async function getReviewBatch(client: SupabaseClient<ReviewDatabase>, organizationId: string) {
  const { data: batch, error: batchError } = await client.from('guide_reference_import_batches')
    .select('id,source_retrieved_on,expected_rows,sealed_at')
    .eq('organization_id', organizationId).eq('state','review_ready')
    .order('sealed_at',{ascending:false}).limit(1).maybeSingle()
  if (batchError) throw new Error('تعذر تحميل دفعة الدليل المعتمدة للمراجعة')
  return batch
}

async function checkBatchIntegrity(client: SupabaseClient<ReviewDatabase>, organizationId: string, batch: {id:string;expected_rows:number}) {
  if (!Number.isSafeInteger(batch.expected_rows) || batch.expected_rows<=0) return {summary:null,anomaly:'EXPECTED_ROWS_MISMATCH' as const}
  try {
    const summary = await reviewSummary(async key => {
      let query = client.from('guide_reference_import_rows').select('source_id',{count:'exact',head:true})
        .eq('organization_id',organizationId).eq('batch_id',batch.id)
      if (key === 'verified_identity' || key === 'auto_publish') query = query.eq(key,true)
      else if (key !== 'total') {
        if (decisionStates.includes(key as typeof decisionStates[number])) {
          query = query.eq('decision', key as typeof decisionStates[number])
        } else if (referencePriceStates.includes(key as typeof referencePriceStates[number])) {
          query = query.eq('price_status', key as typeof referencePriceStates[number])
        } else throw new Error('حقل إحصاء غير معروف')
      }
      const { count, error } = await query
      if (error) throw new Error('تعذر قراءة إحصاء المراجع')
      return count
    },batch.expected_rows)
    return { summary, anomaly:null }
  } catch(error) {
    if (error instanceof GuideReferenceIntegrityError) return {summary:null,anomaly:error.code}
    throw error
  }
}
async function assertScopeUnchanged(supabase:SupabaseClient<Database>,userId:string,scopeKey:string) {
  const next = await requireGuideReferenceScope(supabase,userId)
  if(next.scopeKey!==scopeKey) throw new Error('تغيّر نطاق مراجعة الدليل. أعد القراءة.')
}

// Opaque cache scope only: no raw organization/user/role/branch IDs returned.
export const readGuideReferenceScope = createServerFn({method:'POST'})
  .middleware([guideReviewNoStore,requireSupabaseAuth])
  .handler(async ({context}) => {
    const {scopeKey}=await requireGuideReferenceScope(context.supabase,context.userId)
    return {scopeKey}
  })

export const readGuideReferenceReview = createServerFn({ method: 'POST' })
  .middleware([guideReviewNoStore,requireSupabaseAuth])
  .validator((raw: unknown) => input.parse(raw))
  .handler(async ({ data, context }) => {
    const {organizationId,scopeKey} = await requireGuideReferenceScope(context.supabase, context.userId)
    // Caller-scoped RLS; scope and sealed reference integrity before any row payload.
    const client = context.supabase as unknown as SupabaseClient<ReviewDatabase>
    const batch = await getReviewBatch(client, organizationId)
    const empty = {scopeKey,batch:null,rows:[],count:0,page:data.page,pageSize:50,summary:null}
    if (!batch) {
      await assertScopeUnchanged(context.supabase,context.userId,scopeKey)
      return {...empty,anomaly:null}
    }
    const integrity = await checkBatchIntegrity(client,organizationId,batch)
    if (integrity.anomaly || !integrity.summary) {
      await assertScopeUnchanged(context.supabase,context.userId,scopeKey)
      return {...empty,anomaly:integrity.anomaly}
    }
    let query = client.from('guide_reference_import_rows')
      .select('source_id,name,scientific_name,manufacturer,concentration,packaging,agent_name,source_item_code,reference_price_yer,price_status,decision,candidates_count',{count:'exact'})
      .eq('organization_id',organizationId).eq('batch_id',batch.id)
    if (data.availability !== 'all') query = query.eq('price_status',data.availability)
    if (data.decision !== 'all') query = query.eq('decision',data.decision)
    // Literal search only, no PostgREST OR grammar assembled from untrusted input.
    if (data.search) query = query.ilike(data.field, '%' + data.search.replace(/[\\%_]/g, '\\$&') + '%')
    const { data: rows, count, error } = await query.order('source_id',{ascending:true}).range((data.page-1)*50,data.page*50-1)
    if (error || count == null) throw new Error('تعذر قراءة مراجع الدليل')
    await assertScopeUnchanged(context.supabase,context.userId,scopeKey)
    return {scopeKey,batch,rows:rows??[],count,page:data.page,pageSize:50,summary:integrity.summary,anomaly:null}
  })

// Read-only compatibility endpoint; UI uses one integrity-gated combined response.
export const readGuideReferenceSummary = createServerFn({ method: 'POST' })
  .middleware([guideReviewNoStore,requireSupabaseAuth])
  .handler(async ({ context }) => {
    const {organizationId,scopeKey}=await requireGuideReferenceScope(context.supabase,context.userId)
    const client=context.supabase as unknown as SupabaseClient<ReviewDatabase>
    const batch=await getReviewBatch(client,organizationId)
    if (!batch) {
      await assertScopeUnchanged(context.supabase,context.userId,scopeKey)
      return {scopeKey,batchId:null,expectedRows:null,summary:null,anomaly:null}
    }
    const integrity=await checkBatchIntegrity(client,organizationId,batch)
    await assertScopeUnchanged(context.supabase,context.userId,scopeKey)
    if(integrity.anomaly || !integrity.summary) return {scopeKey,batchId:null,expectedRows:null,summary:null,anomaly:integrity.anomaly}
    return {scopeKey,batchId:batch.id,expectedRows:batch.expected_rows,summary:integrity.summary,anomaly:null}
  })
