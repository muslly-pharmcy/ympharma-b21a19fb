// Single source of truth for inbound WhatsApp webhook handling.
// Both /api/whatsapp-webhook (legacy path) and /api/public/hooks/whatsapp
// delegate here so the security contract cannot drift between them.
import { createHmac, timingSafeEqual } from 'node:crypto'

export interface WhatsAppChange {
  field?: string
  value?: {
    messages?: Array<{ id?: string; from?: string; type?: string; timestamp?: string }>
    statuses?: Array<{ id?: string; status?: string; timestamp?: string; recipient_id?: string }>
    metadata?: { phone_number_id?: string; display_phone_number?: string }
  }
}
export interface WhatsAppEntry {
  id?: string
  changes?: WhatsAppChange[]
}
export interface WhatsAppEnvelope {
  object?: string
  entry?: WhatsAppEntry[]
}

/** Constant-time comparison of two UTF-8 strings. */
export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ba.length === 0 || ba.length !== bb.length) return false
  try {
    return timingSafeEqual(ba, bb)
  } catch {
    return false
  }
}

/** Verify Meta's `x-hub-signature-256` header against the exact raw body bytes. */
export function verifySignature(rawBody: string | Uint8Array, header: string | null, secret: string): boolean {
  if (!secret || !header || !/^sha256=[a-fA-F0-9]{64}$/.test(header)) return false
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex')
  const a = Buffer.from(header.slice('sha256='.length), 'hex')
  const b = Buffer.from(expected, 'hex')
  if (a.length === 0 || a.length !== b.length) return false
  try {
    return timingSafeEqual(a, b)
  } catch {
    return false
  }
}

/** Meta GET verification handshake. Returns the Response to send. */
export function handleVerification(request: Request): Response {
  const url = new URL(request.url)
  const expected = process.env['WHATSAPP_VERIFY_TOKEN'] ?? ''
  if (!expected) return new Response('not configured', { status: 500 })
  const mode = url.searchParams.get('hub.mode')
  const token = url.searchParams.get('hub.verify_token')
  const challenge = url.searchParams.get('hub.challenge')
  if (mode === 'subscribe' && token && challenge && safeEqual(token, expected)) {
    return new Response(challenge, { status: 200, headers: { 'content-type': 'text/plain' } })
  }
  return new Response('forbidden', { status: 403 })
}

/** Legacy identity projection only; never stores the entire signed envelope. */
export function toEventRows(
  envelope: WhatsAppEnvelope,
  correlationId: string,
): Array<Record<string, unknown>> {
  const rows: Array<Record<string, unknown>> = []
  for (const entry of envelope.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value
      if (!value) continue
      const meta = value.metadata ?? {}
      for (const m of value.messages ?? []) {
        if (!m.id) continue
        rows.push({
          message_id: m.id,
          event_type: 'message',
          direction: 'inbound',
          from_number: m.from ?? null,
          phone_number_id: meta.phone_number_id ?? null,
          payload: { event_type: 'message', direction: 'inbound' },
          correlation_id: correlationId,
        })
      }
      for (const s of value.statuses ?? []) {
        if (!s.id) continue
        rows.push({
          message_id: `${s.id}:${s.status ?? 'unknown'}`,
          event_type: 'status',
          direction: 'outbound',
          from_number: s.recipient_id ?? null,
          phone_number_id: meta.phone_number_id ?? null,
          payload: { event_type: 'status', direction: 'outbound', status: s.status ?? 'unknown' },
          correlation_id: correlationId,
        })
      }
    }
  }
  return rows
}

/** The legacy table is global and lacks tenant/branch scope. Even a valid provider
 * signature does not authorize writing customer information into it. */
export async function persistEvents(
  _envelope: WhatsAppEnvelope,
  _correlationId: string,
): Promise<{ disposition: 'held_unscoped'; inserted: 0; duplicates: 0 }> {
  return { disposition: 'held_unscoped', inserted: 0, duplicates: 0 }
}

// Tiny in-memory sliding window (per Worker instance); the caller uses a fixed
// key after signature and scope validation, never a spoofable forwarded IP.
const rlBuckets = new Map<string, number[]>()
export function rateLimit(key: string, windowMs = 60_000, max = 120): boolean {
  const now = Date.now()
  const arr = (rlBuckets.get(key) ?? []).filter((t) => now - t < windowMs)
  if (arr.length >= max) {
    rlBuckets.set(key, arr)
    return false
  }
  arr.push(now)
  rlBuckets.set(key, arr)
  return true
}

const MAX_WEBHOOK_BYTES = 1_048_576
const numericId = /^[1-9]\d{4,24}$/
const plainObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x)
const boundedText = (x: unknown): x is string =>
  typeof x === 'string' && x.length > 0 && x.length <= 1024

/** Bound the body before accumulating or decoding it. */
async function readBoundedBody(request: Request): Promise<Uint8Array | null> {
  const length = request.headers.get('content-length')
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_WEBHOOK_BYTES)) return null
  if (!request.body) return new Uint8Array()
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > MAX_WEBHOOK_BYTES) {
        // Do not wait for a potentially hostile source to finish.
        void reader.cancel().catch(() => undefined)
        return null
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const raw = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    raw.set(chunk, offset)
    offset += chunk.byteLength
  }
  return raw
}

/** Signed identity check for all changes, not just the first entry. */
function validateEnvelope(raw: unknown, wabaId: string, phoneNumberId: string): 'valid' | 'malformed' | 'forbidden' {
  if (!plainObject(raw) || raw.object !== 'whatsapp_business_account' || !Array.isArray(raw.entry)
    || raw.entry.length === 0 || raw.entry.length > 100) return 'malformed'
  for (const entry of raw.entry) {
    if (!plainObject(entry) || !boundedText(entry.id) || !Array.isArray(entry.changes)
      || entry.changes.length === 0 || entry.changes.length > 200) return 'malformed'
    if (entry.id !== wabaId) return 'forbidden'
    for (const change of entry.changes) {
      if (!plainObject(change) || change.field !== 'messages' || !plainObject(change.value)) return 'malformed'
      const value = change.value
      if (value.messaging_product !== 'whatsapp' || !plainObject(value.metadata)
        || !boundedText(value.metadata.phone_number_id)) return 'malformed'
      if (value.metadata.phone_number_id !== phoneNumberId) return 'forbidden'
      for (const field of ['messages', 'statuses'] as const) {
        const events = value[field]
        if (events === undefined) continue
        if (!Array.isArray(events) || events.length > 1000
          || !events.every(event => plainObject(event) && boundedText(event.id))) return 'malformed'
      }
      const messages = Array.isArray(value.messages) ? value.messages.length : 0
      const statuses = Array.isArray(value.statuses) ? value.statuses.length : 0
      if (messages + statuses === 0) return 'malformed'
    }
  }
  return 'valid'
}

function heldResponse() {
  return new Response('delivery_not_committed', { status: 503, headers: {'retry-after':'60'} })
}

/** Never acknowledge a message unless its tenant-scoped durable receipt exists.
 * The old global event table cannot provide that evidence, so all verified events
 * remain on a retryable hold. This is not a functioning inbound bot yet. */
export async function handleInboundPost(request: Request, correlationId: string): Promise<Response> {
  const secret = process.env['WHATSAPP_APP_SECRET'] ?? ''
  const wabaId = process.env['WHATSAPP_WABA_ID'] ?? ''
  const phoneNumberId = process.env['WHATSAPP_PHONE_NUMBER_ID'] ?? ''
  if (!secret || !numericId.test(wabaId) || !numericId.test(phoneNumberId)) {
    return heldResponse()
  }
  let raw: Uint8Array | null
  try {
    raw = await readBoundedBody(request)
  } catch {
    return new Response('invalid request', {status:400})
  }
  if (raw === null) return new Response('payload too large', {status:413})
  if (!verifySignature(raw, request.headers.get('x-hub-signature-256'), secret)) {
    return new Response('invalid signature', { status: 401 })
  }
  let envelope: unknown
  try {
    envelope = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(raw))
  } catch {
    return new Response('invalid payload', {status:400})
  }
  const scope = validateEnvelope(envelope, wabaId, phoneNumberId)
  if (scope === 'malformed') return new Response('invalid payload', {status:400})
  if (scope === 'forbidden') return new Response('forbidden', {status:403})
  if (!rateLimit('whatsapp:verified-account')) {
    return new Response('rate_limited', { status: 429, headers: { 'retry-after': '30' } })
  }
  // Hold explicitly without logging payload, identifiers or raw database errors.
  await persistEvents(envelope as WhatsAppEnvelope, correlationId)
  return heldResponse()
}
