/**
 * WhatsApp Cloud API sender (server-only).
 *
 * Equivalent of the requested `send-whatsapp-notification` function, implemented
 * as an internal server module instead of a Supabase Edge Function (this stack
 * runs its backend inside the app itself).
 *
 * Credentials are read from server secrets at call time — never at module scope,
 * never shipped to the browser.
 */
import { normalizePhone } from '@/lib/auth/phone'

const GRAPH_VERSION = 'v20.0'
const TIMEOUT_MS = 12_000

export interface WhatsAppSendResult {
  ok: boolean
  messageId?: string
  outcome?: 'accepted_by_provider' | 'rejected' | 'unknown'
  to?: string
  error?: string
  code?: string
}

function config(): { token: string; phoneNumberId: string } | null {
  const token = process.env['WHATSAPP_ACCESS_TOKEN'] ?? ''
  const phoneNumberId = process.env['WHATSAPP_PHONE_NUMBER_ID'] ?? ''
  if (!token || /\s/.test(token) || !/^[1-9]\d{5,24}$/.test(phoneNumberId)) return null
  return { token, phoneNumberId }
}


/** WhatsApp expects digits only, no leading `+`. */
export function toWhatsAppNumber(raw: string): string | null {
  const e164 = normalizePhone(raw)
  return e164 ? e164.replace(/^\+/, '') : null
}

function classify(status: number, body: unknown): { error: string; code: string } {
  const err = (body as { error?: { message?: string; code?: number; error_subcode?: number } })?.error
  const code = String(typeof err?.code === 'number' && Number.isSafeInteger(err.code) && err.code > 0 ? err.code : status)
  if (status === 401 || err?.code === 190) {
    return { error: 'رمز الوصول لواتساب غير صالح أو منتهي الصلاحية — يلزم تحديثه.', code }
  }
  if (err?.code === 131030) {
    return { error: 'الرقم غير مضاف لقائمة الأرقام المسموح بها في حساب واتساب التجريبي.', code }
  }
  if (err?.code === 131047 || err?.code === 131026) {
    return {
      error:
        'لا يمكن إرسال رسالة نصية حرة لهذا الرقم (خارج نافذة 24 ساعة أو الرقم غير مسجّل في واتساب) — يلزم استخدام قالب معتمد.',
      code,
    }
  }
  if (status === 429 || err?.code === 130429) {
    return { error: 'تم تجاوز حد الإرسال المسموح به مؤقتاً — أعد المحاولة لاحقاً.', code }
  }
  return { error: 'رفض مزود واتساب طلب الإرسال. راجع إعدادات الخدمة.', code }
}

async function post(body: Record<string, unknown>): Promise<WhatsAppSendResult> {
  const cfg = config()
  if (!cfg) {
    return { ok: false, error: 'إعدادات واتساب غير مكتملة على الخادم.', code: 'not_configured' }
  }
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${cfg.phoneNumberId}/messages`

  // A POST may have reached Meta even when no response was received. Do not retry
  // here; an operator/reconciler must check the event before an authorized retry.
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    const json: unknown = await res.json().catch(() => null)
    if (res.ok) {
      const receipt = json as { messages?: Array<{ id?: unknown }>; error?: unknown } | null
      const id = receipt?.messages?.[0]?.id
      if (receipt?.error != null || !Array.isArray(receipt?.messages) || receipt.messages.length !== 1
        || typeof id !== 'string' || !/^wamid\.[A-Za-z0-9+/=_-]{1,512}$/.test(id)) {
        return unknownOutcome()
      }
      return { ok: true, messageId: id, to: String(body['to'] ?? ''), outcome: 'accepted_by_provider' }
    }
    if (res.status >= 500 || res.status === 408 || (res.status >= 300 && res.status < 400)) {
      console.error('[whatsapp:send] provider outcome unknown', { status: res.status })
      return unknownOutcome()
    }
    const classified = classify(res.status, json)
    console.error('[whatsapp:send] rejected', { status: res.status, code: classified.code })
    return { ok: false, ...classified, outcome: 'rejected' }
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    console.error('[whatsapp:send] provider outcome unknown', { aborted })
    return unknownOutcome()
  } finally {
    clearTimeout(timer)
  }
}

function unknownOutcome(): WhatsAppSendResult {
  return {
    ok: false,
    error: 'لم يتأكد قبول الرسالة. راجع سجل واتساب قبل إعادة المحاولة حتى لا تتكرر.',
    code: 'outcome_unknown',
    outcome: 'unknown',
  }
}

/** Send a free-form text message (valid inside the 24h customer service window). */
export async function sendWhatsAppText(rawPhone: string, text: string): Promise<WhatsAppSendResult> {
  const to = toWhatsAppNumber(rawPhone)
  if (!to) return { ok: false, error: 'رقم الهاتف غير صالح.', code: 'invalid_phone' }
  return post({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'text',
    text: { preview_url: false, body: text.slice(0, 4000) },
  })
}

/** Send an approved template message (works outside the 24h window). */
export async function sendWhatsAppTemplate(
  rawPhone: string,
  templateName: string,
  languageCode = 'ar',
  bodyParams: string[] = [],
): Promise<WhatsAppSendResult> {
  const to = toWhatsAppNumber(rawPhone)
  if (!to) return { ok: false, error: 'رقم الهاتف غير صالح.', code: 'invalid_phone' }
  return post({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'template',
    template: {
      name: templateName,
      language: { code: languageCode },
      ...(bodyParams.length > 0
        ? {
            components: [
              {
                type: 'body',
                parameters: bodyParams.map((t) => ({ type: 'text', text: t })),
              },
            ],
          }
        : {}),
    },
  })
}

// ---------------- order notification ----------------

export interface OrderNotificationInput {
  orderId: string
  total: number
  address: string
  status: string
  customerName?: string | null
  currency?: string
  paymentMethod?: string | null
}

const STATUS_AR: Record<string, string> = {
  pending: 'قيد المراجعة',
  confirmed: 'مؤكد',
  processing: 'قيد التجهيز',
  shipped: 'قيد التوصيل',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
}

export function buildOrderNotificationText(input: OrderNotificationInput): string {
  const currency = input.currency ?? 'ر.ي'
  const shortRef = input.orderId.slice(0, 8).toUpperCase()
  const lines = [
    '🩺 *صيدلية المصلي*',
    input.customerName ? `أهلاً ${input.customerName}،` : 'أهلاً بك،',
    'تم استلام طلبك بنجاح ✅',
    '',
    `رقم الطلب: ${shortRef}`,
    `الإجمالي: ${Math.round(input.total).toLocaleString('ar-EG')} ${currency}`,
    `عنوان التوصيل: ${input.address}`,
    `حالة الطلب: ${STATUS_AR[input.status] ?? input.status}`,
  ]
  if (input.paymentMethod) lines.push(`طريقة الدفع: ${input.paymentMethod}`)
  lines.push('', 'سنوافيك بأي تحديث فور تجهيز الطلب. شكراً لثقتك بنا 💚')
  return lines.join('\n')
}

/** Automatic notifications are held until ownership, consent, tenant scope and durable dispatch receipts are verified. */
export async function whatsappNotificationsEnabled(): Promise<boolean> {
  return false
}

/** Legacy callers may invoke this without blocking checkout, but cannot send arbitrary customer data. */
export async function notifyOrderPlaced(
  _phone: string,
  _input: OrderNotificationInput,
): Promise<WhatsAppSendResult> {
  return {
    ok: false,
    error: 'إشعار الطلب التلقائي معلّق حتى التحقق من المستلم والموافقة.',
    code: 'held_recipient_unverified',
  }
}

export function whatsappTransportStatus() {
  const cfg = config()
  return {
    configured: cfg !== null,
    phoneNumberId: cfg?.phoneNumberId ?? '',
    wabaId: process.env['WHATSAPP_WABA_ID'] ?? '',
    graphVersion: GRAPH_VERSION,
    automatic: 'held_recipient_unverified' as const,
    inbound: 'held_unscoped' as const,
  }
}
