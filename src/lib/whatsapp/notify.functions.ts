import { checkAppRole } from '../app-role-check.server'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { resolveWhatsAppTestRecipient } from './test-recipient'

const testInput = z.object({
  phone: z.string().min(6).max(30),
  message: z.string().max(1000).optional().nullable(),
  templateName: z.string().min(1).max(120).optional().nullable(),
})

export interface WhatsAppTestResult {
  ok: boolean
  messageId?: string
  error?: string
  code?: string
}

/**
 * Admin-only manual test send ("send-whatsapp-notification").
 * Sends a free-form text, or an approved template when `templateName` is given.
 */
export const sendWhatsAppNotification = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => testInput.parse(raw))
  .handler(async ({ data, context }): Promise<WhatsAppTestResult> => {
    if (!(await checkAppRole(context.supabase, context.userId, 'admin'))) throw new Error('صلاحيات المدير مطلوبة')
    const allowedRecipient = resolveWhatsAppTestRecipient(
      data.phone,
      process.env['WHATSAPP_TEST_RECIPIENTS'] ?? process.env['WHATSAPP_TEST_RECIPIENT'] ?? '',
    )
    if (!allowedRecipient) {
      return { ok: false, error: 'الإرسال التجريبي متاح فقط للأرقام المعتمدة في إعدادات الخادم', code: 'recipient_not_allowed' }
    }
    const allowedTemplate = process.env['WHATSAPP_TEST_TEMPLATE_NAME'] ?? ''
    if (data.templateName && (!allowedTemplate || data.templateName !== allowedTemplate)) {
      return { ok: false, error: 'قالب الرسالة غير معتمد للاختبار', code: 'template_not_allowed' }
    }
    const { sendWhatsAppText, sendWhatsAppTemplate } = await import('./send.server')
    const result = data.templateName
      ? await sendWhatsAppTemplate(allowedRecipient, allowedTemplate, 'ar')
      : await sendWhatsAppText(
          allowedRecipient,
          'رسالة اختبار من صيدلية المصلي — نظام إشعارات واتساب يعمل بنجاح.',
        )
    return {
      ok: result.ok,
      ...(result.messageId ? { messageId: result.messageId } : {}),
      ...(result.error ? { error: result.error } : {}),
      ...(result.code ? { code: result.code } : {}),
    }
  })

/** Admin-only: is the WhatsApp integration configured on the server? */
export const getWhatsAppStatus = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await checkAppRole(context.supabase, context.userId, 'admin'))) throw new Error('صلاحيات المدير مطلوبة')
    const phoneNumberId = process.env['WHATSAPP_PHONE_NUMBER_ID'] || '1261889173677539'
    return {
      configured: Boolean(process.env['WHATSAPP_ACCESS_TOKEN'] && phoneNumberId),
      phoneNumberId,
      wabaId: process.env['WHATSAPP_WABA_ID'] ?? '',
      graphVersion: 'v20.0',
    }
  })
