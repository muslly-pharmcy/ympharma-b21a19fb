// Temporary pharmacy-stock hold for signed-in customers. Pure rules only: the
// existing `storefront-checkout` backend function decides price, stock and
// organization. Nothing here carries a price to the screen.

import { publicCartProductEligible } from '../cart-review-policy'

export const HOLD_FUNCTION = 'storefront-checkout'
export const HOLD_MAX_QUANTITY = 99

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SUBTOTAL = /^\d+\.\d{4}$/
const CURRENCY = /^[A-Z]{3}$/

export type HoldItem = { product_id: string; quantity: number }

type HoldCartRow = {
  product_id?: string | null
  quantity?: number | null
  product?: { id?: string | null; status?: string | null; is_public?: boolean | null; name_ar?: string | null; requires_prescription?: boolean | null } | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The whole cart must qualify; one prescription or malformed line rejects it. */
export function buildHoldItems(rows: readonly HoldCartRow[]): HoldItem[] | null {
  if (!rows.length) return null
  const seen = new Set<string>()
  const items: HoldItem[] = []
  for (const row of rows) {
    const id = row.product_id
    const quantity = row.quantity
    if (typeof id !== 'string' || !UUID.test(id) || seen.has(id)) return null
    if (!publicCartProductEligible(id, row.product)) return null
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > HOLD_MAX_QUANTITY) return null
    seen.add(id)
    items.push({ product_id: id, quantity })
  }
  return items
}

/** Identifies one user's exact cart; any change gives a different value. */
export function holdCartFingerprint(userId: string, items: readonly HoldItem[]): string {
  const lines = items.map((it) => `${it.product_id}:${it.quantity}`).sort()
  return `${userId}|${lines.join(',')}`
}

export type HoldQuoteLine = { productId: string; quantity: number; unit: string | null; available: boolean | null }
export type HoldQuote = { subtotal: string; currency: string; lines: HoldQuoteLine[] }

/** Accepts only a quote that answers exactly the cart that was sent. */
export function parseHoldQuote(payload: unknown, items: readonly HoldItem[]): HoldQuote | null {
  if (!isRecord(payload)) return null
  const subtotal = payload['subtotal']
  const currency = payload['currency']
  const quoted = payload['items']
  if (payload['type'] !== 'merchandise_quote' || payload['stock_reserved'] !== false) return null
  if (typeof subtotal !== 'string' || !SUBTOTAL.test(subtotal)) return null
  if (typeof currency !== 'string' || !CURRENCY.test(currency)) return null
  if (!Array.isArray(quoted) || quoted.length !== items.length) return null
  const wanted = new Map(items.map((it) => [it.product_id, it.quantity]))
  const lines: HoldQuoteLine[] = []
  for (const entry of quoted) {
    if (!isRecord(entry)) return null
    const id = entry['product_id']
    if (typeof id !== 'string' || wanted.get(id) !== entry['quantity']) return null
    const quantity = wanted.get(id)
    if (quantity === undefined) return null
    wanted.delete(id)
    const unit = entry['unit']
    const available = entry['available']
    lines.push({
      productId: id,
      quantity,
      unit: typeof unit === 'string' && unit.trim() && unit.length <= 40 ? unit.trim() : null,
      available: typeof available === 'boolean' ? available : null,
    })
  }
  return wanted.size === 0 ? { subtotal, currency, lines } : null
}

export function quoteCanBeHeld(quote: HoldQuote): boolean {
  // Unknown is not a confirmed quantity. Reserve only a nonempty quote
  // with an explicit affirmative availability response for every line.
  return quote.lines.length > 0 && quote.lines.every((line) => line.available === true)
}

export function buildReserveBody(items: readonly HoldItem[], quote: HoldQuote, requestId: string) {
  return {
    action: 'reserve' as const,
    items: items.map((it) => ({ product_id: it.product_id, quantity: it.quantity })),
    request_id: requestId,
    expected_subtotal: quote.subtotal,
    currency: quote.currency,
  }
}

export type HeldReservation = { reservationId: string; expiresAt: string }

/** A hold counts only when the backend says held, unpaid and still running. */
export function parseHeldReservation(payload: unknown, now: number = Date.now()): HeldReservation | null {
  if (!isRecord(payload)) return null
  const id = payload['reservation_id']
  const expiresAt = payload['expires_at']
  if (typeof id !== 'string' || !id.trim() || id.length > 100) return null
  if (payload['status'] !== 'held' || payload['payment_confirmed'] !== false) return null
  if (typeof expiresAt !== 'string') return null
  const until = Date.parse(expiresAt)
  if (!Number.isFinite(until) || until <= now) return null
  return { reservationId: id, expiresAt }
}

export type HoldStatus = { status: 'held' | 'cancelled' | 'expired' | 'unknown'; expiresAt: string | null }

export function parseHoldStatus(payload: unknown, reservationId: string): HoldStatus | null {
  if (!isRecord(payload) || payload['reservation_id'] !== reservationId) return null
  const raw = payload['status']
  if (typeof raw !== 'string') return null
  const expiresAt = payload['expires_at']
  const status = raw === 'held' ? 'held' : raw === 'cancelled' || raw === 'canceled' ? 'cancelled' : raw === 'expired' ? 'expired' : 'unknown'
  return { status, expiresAt: typeof expiresAt === 'string' && Number.isFinite(Date.parse(expiresAt)) ? expiresAt : null }
}

// ---- Request memory: per backend project and per user, never a price. ----

type HoldStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export type HoldMemo = { fingerprint: string; requestId: string; reservation?: HeldReservation }

export function holdMemoKey(projectId: string, userId: string): string {
  return `muslly:${projectId}:pharmacy-hold:${userId}`
}

export function readHoldMemo(store: HoldStore, key: string): HoldMemo | null {
  try {
    const parsed: unknown = JSON.parse(store.getItem(key) ?? 'null')
    if (!isRecord(parsed)) return null
    const fingerprint = parsed['fingerprint']
    const requestId = parsed['requestId']
    if (typeof fingerprint !== 'string' || typeof requestId !== 'string' || !UUID.test(requestId)) return null
    const saved = parsed['reservation']
    if (isRecord(saved) && typeof saved['reservationId'] === 'string' && typeof saved['expiresAt'] === 'string') {
      return { fingerprint, requestId, reservation: { reservationId: saved['reservationId'], expiresAt: saved['expiresAt'] } }
    }
    return { fingerprint, requestId }
  } catch {
    return null
  }
}

function writeHoldMemo(store: HoldStore, key: string, memo: HoldMemo): void {
  try {
    store.setItem(key, JSON.stringify(memo))
  } catch {
    // Storage may be unavailable; the request still works for this page view.
  }
}

/** Same user and same cart keep one request id, so a retry cannot hold twice. */
export function ensureHoldRequestId(store: HoldStore, key: string, fingerprint: string, makeId: () => string): string {
  const memo = readHoldMemo(store, key)
  if (memo && memo.fingerprint === fingerprint && !memo.reservation) return memo.requestId
  const requestId = makeId()
  writeHoldMemo(store, key, { fingerprint, requestId })
  return requestId
}

export function rememberHeldReservation(store: HoldStore, key: string, fingerprint: string, requestId: string, reservation: HeldReservation): void {
  writeHoldMemo(store, key, { fingerprint, requestId, reservation })
}

export function clearHoldMemo(store: HoldStore, key: string): void {
  try {
    store.removeItem(key)
  } catch {
    // Nothing to clear.
  }
}
