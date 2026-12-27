import { submitSchema } from './medical-request-schema'

export async function submitMedicalRequestServer(raw: unknown) {
  const data = submitSchema.parse(raw)
  const { getPublicSupabase } = await import('./supabase-public.server')
  const supabase = getPublicSupabase()

  const { data: row, error } = await supabase
    .from('medical_requests')
    .insert({
      full_name: data.full_name,
      phone: data.phone,
      request_type: data.request_type,
      note: data.note && data.note.length > 0 ? data.note : null,
    })
    .select('id, created_at')
    .single()

  if (error) {
    console.error('[submitMedicalRequest] local insert failed')
    throw new Error('تعذر إرسال الطلب. حاول مرة أخرى.')
  }

  // Alert only a separately verified, explicitly configured pharmacy inbox.
  // No patient identifier, clinical content, request category or contact appears
  // in email. The full request is retained only in the protected source record.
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

  // CRM bridge → Google Sheets (best effort).
  try {
    const { syncCrmEvent } = await import('@/lib/integrations/google-sheets/sync.server')
    void syncCrmEvent({
      source: 'inquiry',
      category: data.request_type === 'medication' ? 'طلب دواء' : data.request_type === 'consultation' ? 'استشارة' : data.request_type === 'delivery' ? 'توصيل' : 'أخرى',
      fullName: data.full_name,
      phone: data.phone,
      details: data.note && data.note.length > 0 ? data.note : 'بدون ملاحظات',
    })
  } catch {
    /* non-blocking */
  }

  return { id: row?.id as string, ok: true as const }
}

