import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

const submitSchema = z.object({
  full_name: z.string().trim().min(2, 'الاسم قصير جداً').max(120),
  phone: z.string().trim().min(5, 'رقم الهاتف غير صالح').max(40),
  request_type: z.enum(['medication', 'consultation', 'delivery', 'other']),
  note: z.string().trim().max(2000).optional().or(z.literal('')),
})

export const submitMedicalRequest = createServerFn({ method: 'POST' })
  .validator((raw: unknown) => submitSchema.parse(raw))
  .handler(async ({ data }) => {
    const { getPublicSupabase } = await import('./supabase-public.server')
    const supabase = getPublicSupabase()

    // The anonymous writer may insert a new record but must not read records.
    const id = crypto.randomUUID()
    const { error } = await supabase
      .from('medical_requests')
      .insert({
        id,
        status: 'new',
        full_name: data.full_name,
        phone: data.phone,
        request_type: data.request_type,
        note: data.note && data.note.length > 0 ? data.note : null,
      })

    if (error) {
      console.error('[submitMedicalRequest] insert failed')
      throw new Error('تعذر إرسال الطلب. حاول مرة أخرى.')
    }

    // Staff notification is separate from durable request storage.
    // Require an explicitly configured, reviewed inbox. No contact details or notes
    // leave the protected record; CRM export stays off for this request path.
    const inbox = process.env.PHARMACY_INBOX_EMAIL?.trim()
    if (inbox) {
      try {
        const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
        const { error: notifyError } = await supabaseAdmin.rpc('enqueue_email', {
          queue_name: 'transactional_emails',
          payload: {
            to: inbox,
            subject: 'طلب جديد من موقع صيدلية المصلي',
            html: `<p dir="rtl">طلب جديد محفوظ. المرجع الداخلي: ${id}</p>`,
            template_name: 'medical_request',
          },
        })
        if (notifyError) console.warn('[submitMedicalRequest] notification enqueue failed', id)
      } catch {
        console.warn('[submitMedicalRequest] notification enqueue failed', id)
      }
    } else {
      console.warn('[submitMedicalRequest] notification destination not configured', id)
    }
    return { id, ok: true as const }
  })


