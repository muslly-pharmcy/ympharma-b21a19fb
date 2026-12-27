import { submitSchema } from './medical-request-schema'

const UNCONFIRMED = 'تعذّر تأكيد تسجيل الطلب. احتفظ برقم المتابعة واستفسر من الصيدلية أو أعد المحاولة بنفس الرقم.'

export async function submitMedicalRequestServer(raw: unknown) {
  const data = submitSchema.parse(raw)
  const { getPublicSupabase } = await import('./supabase-public.server')
  const supabase = getPublicSupabase()

  // Guest INSERT is permitted, but SELECT is not. The attempt UUID is generated
  // by the browser and reused on retry. Explicitly require a successful 201,
  // never widen RLS, and never use insert().select() for the guest receipt.
  try {
    const { error, status } = await supabase.from('medical_requests').insert({
      id: data.request_id,
      full_name: data.full_name,
      phone: data.phone,
      request_type: data.request_type,
      note: data.note || null,
      status: 'new',
    })
    // A duplicate could mean a previous attempt committed or a collision.
    // Do not acknowledge it as a new success or send another notification.
    if (error || status !== 201) throw new Error(UNCONFIRMED)
  } catch {
    console.warn('[submitMedicalRequest] local receipt unconfirmed')
    throw new Error(UNCONFIRMED)
  }

  // Alert only a separately verified, explicitly configured pharmacy inbox.
  // No patient identifier, clinical content, category or contact appears.
  // Delivery is best effort; a queued alert does not prove staff receipt.
  const recipient = process.env.PHARMACY_INBOX_EMAIL?.trim()
  const verified = process.env.VERIFIED_MEDICAL_NOTIFICATION_INBOX?.trim()
  const singleMailbox = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/
  if (recipient && verified && recipient === verified && singleMailbox.test(recipient)) {
    try {
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
      const { error: queueError } = await supabaseAdmin.rpc('enqueue_email', {
        queue_name: 'transactional_emails',
        payload: {
          to: recipient,
          subject: 'تنبيه جديد من صيدلية المصلي',
          html: '<div dir="rtl">يوجد تحديث في نظام الصيدلية. يرجى استخدام قناة العمل المعتمدة للاطلاع عليه.</div>',
          template_name: 'medical_request',
        },
      })
      if (queueError) console.warn('[submitMedicalRequest] notification enqueue failed')
    } catch {
      console.warn('[submitMedicalRequest] notification enqueue failed')
    }
  }

  // The protected request is the durable source; hold Google Sheets egress
  // until destination, access and data-minimization are independently verified.
  return { id: data.request_id, ok: true as const }
}
