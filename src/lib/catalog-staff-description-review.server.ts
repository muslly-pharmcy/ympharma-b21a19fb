// REVIEW ONLY: do not wire into a server function before the matching DB
// contract, direct API ACL cutover, auth/cache policy and release gates pass.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/integrations/supabase/types'
import { z } from 'zod'
import { getActorFromSupabase, requirePermission } from './session.server'

const identitySchema = z.string().uuid()
const receiptSchema = z.object({
  product_id: identitySchema,
  organization_id: identitySchema,
  description_ar: z.string().nullable(),
  description_en: z.string().nullable(),
}).strict()
const intersectionRoles = new Set(['owner', 'admin', 'manager', 'pharmacist'])

type ReviewReceipt = z.infer<typeof receiptSchema>
export type StaffDescriptionReviewResult =
  | { state: 'available'; receipt: ReviewReceipt }
  | { state: 'unavailable'; reason: 'STAFF_DESCRIPTION_UNAVAILABLE' }

type StaffContext = {
  // This context must only be supplied by the authenticated server middleware.
  supabase: SupabaseClient<Database>
  userId: string
}
type ReviewRpc = (
  name: 'catalog_staff_description_review_v1',
  args: { _actor_id: string; _selected_org: string; _product_id: string },
) => PromiseLike<{ data: unknown; error: unknown }>

const unavailable = (): StaffDescriptionReviewResult => ({
  state: 'unavailable', reason: 'STAFF_DESCRIPTION_UNAVAILABLE',
})

/** Internal review adapter only; there is intentionally no public route. */
export async function readStaffDescriptionForReview(
  context: StaffContext,
  productId: unknown,
): Promise<StaffDescriptionReviewResult> {
  try {
    if (!identitySchema.safeParse(context.userId).success || !identitySchema.safeParse(productId).success) {
      return unavailable()
    }
    // Auth server verifies the caller's per-request bearer header. Do not
    // rely on decoded claims or a cached client session for raw prose.
    const { data: fresh, error: authError } = await context.supabase.auth.getUser()
    const user = fresh?.user
    if (authError || !user || user.id !== context.userId || user.is_anonymous !== false) {
      return unavailable()
    }
    const actor = await getActorFromSupabase(context.supabase, user.id)
    if (actor.userId !== user.id || !identitySchema.safeParse(actor.organizationId).success ||
        actor.branchId !== null || !intersectionRoles.has(actor.orgRole)) {
      return unavailable()
    }
    // Preserve the app's permission check as well as the narrower DB role
    // intersection. Global admin or branch-scoped actors do not override it.
    requirePermission(actor, 'catalog.read')
    const { getMatchingServerCredential, createSelectedAdminClient } = await import('./backend/admin.server')
    const key = getMatchingServerCredential()
    if (!key) return unavailable()
    const admin = createSelectedAdminClient(key, 5000)
    // The review-only DB function is deliberately not in generated live types.
    // It atomically verifies membership/earliest-selection/tie/role/branch
    // and exact product org again. No fallback to a broader table read.
    const rpc = admin.rpc.bind(admin) as unknown as ReviewRpc
    const { data, error } = await rpc('catalog_staff_description_review_v1', {
      _actor_id: actor.userId,
      _selected_org: actor.organizationId,
      _product_id: identitySchema.parse(productId),
    })
    if (error || !Array.isArray(data) || data.length !== 1) return unavailable()
    const receipt = receiptSchema.safeParse(data[0])
    if (!receipt.success || receipt.data.product_id !== productId ||
        receipt.data.organization_id !== actor.organizationId) {
      return unavailable()
    }
    return { state: 'available', receipt: receipt.data }
  } catch {
    // Do not propagate SDK response text, input, raw description, token or
    // correlation metadata into generic error responses, logs or providers.
    return unavailable()
  }
}
