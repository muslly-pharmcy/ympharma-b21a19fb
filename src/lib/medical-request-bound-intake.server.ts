import { submitSchema } from './medical-request-schema'

const UNCONFIRMED = 'تعذّر تأكيد تسجيل الطلب. احتفظ برقم المتابعة واستفسر من الصيدلية أو أعد المحاولة بنفس الرقم.'
const ORG_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ZERO_UUID = '00000000-0000-0000-0000-000000000000'

type BoundArgs = {
  p_request_id: string
  p_organization_id: string
  p_full_name: string
  p_phone: string
  p_request_type: string
  p_note: string | null
}
type BoundResult = { data: unknown; error: unknown; status: number }
type BoundRpc = (args: BoundArgs) => PromiseLike<BoundResult>

/**
 * Review-only staged entry point. Not wired into the existing guest entry
 * until PostgreSQL binding and cutover are independently verified.
 * Never resolves an organization from caller data or reads a request.
 */
export async function submitBoundMedicalRequest(
  raw: unknown,
  organizationId: string | undefined,
  rpc: BoundRpc,
): Promise<{ id: string; ok: true }> {
  try {
    const org = organizationId?.trim().toLowerCase()
    if (!org || !ORG_UUID.test(org) || org === ZERO_UUID) throw new Error(UNCONFIRMED)

    // Reject arbitrary additional fields, including org/source/status.
    const data = submitSchema.strict().parse(raw)
    const result = await rpc({
      p_request_id: data.request_id,
      p_organization_id: org,
      p_full_name: data.full_name,
      p_phone: data.phone,
      p_request_type: data.request_type,
      p_note: data.note || null,
    })

    // RPC inserts once and returns only the supplied UUID. In particular,
    // duplicate-key, ambiguous response, and transport errors never
    // acknowledge another request, retry, look up patient data, or alert.
    if (result.error != null || result.status !== 200 ||
        typeof result.data !== 'string' ||
        result.data.toLowerCase() !== data.request_id.toLowerCase()) {
      throw new Error(UNCONFIRMED)
    }
    return { id: data.request_id, ok: true }
  } catch {
    // Do not disclose raw validation or DB/provider errors, identifiers or notes.
    throw new Error(UNCONFIRMED)
  }
}

/** No guest credentials, no public fallback, no notification/third-party egress. */
export function submitBoundMedicalRequestServer(raw: unknown) {
  return submitBoundMedicalRequest(raw, process.env.VERIFIED_MEDICAL_REQUEST_SOURCE_ORG_ID, async (args) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
    // Supabase generated types cannot know this review-only SQL until staging.
    // Restrict the typed adapter to precisely one scalar-returning RPC.
    const staged = supabaseAdmin as unknown as {
      rpc(name: 'submit_bound_medical_request', args: BoundArgs): PromiseLike<BoundResult>
    }
    return staged.rpc('submit_bound_medical_request', args)
  })
}
