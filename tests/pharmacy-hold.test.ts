import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RETAIL_CHECKOUT_MODE } from '../src/lib/checkout-policy'
import {
  buildHoldItems,
  buildReserveBody,
  ensureHoldRequestId,
  holdCartFingerprint,
  holdMemoKey,
  parseHeldReservation,
  parseHoldQuote,
  parseHoldStatus,
  quoteCanBeHeld,
  readHoldMemo,
  rememberHeldReservation,
} from '../src/lib/store/pharmacy-hold'

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const otc = (product_id: string, quantity: number) => ({ product_id, quantity, product: { id: product_id, name_ar: 'صنف', requires_prescription: false, status: 'approved', is_public: true } })
const quotePayload = (extra: Record<string, unknown> = {}) => ({
  type: 'merchandise_quote', subtotal: '1500.0000', currency: 'YER', stock_reserved: false,
  items: [{ product_id: A, quantity: 2, unit: 'علبة', available: true, unit_price: '750.0000', on_hand: 41 }],
  ...extra,
})
function memoryStore() {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  }
}

describe('temporary pharmacy-stock hold', () => {
  it('sends only product id and a whole quantity from 1 to 99, for carts with no prescription item', () => {
    expect(buildHoldItems([otc(A, 2), otc(B, 99)])).toEqual([{ product_id: A, quantity: 2 }, { product_id: B, quantity: 99 }])
    expect(buildHoldItems([])).toBeNull()
    expect(buildHoldItems([otc(A, 0)])).toBeNull()
    expect(buildHoldItems([otc(A, 1.5)])).toBeNull()
    expect(buildHoldItems([otc(A, 100)])).toBeNull()
    expect(buildHoldItems([otc('not-a-uuid', 1)])).toBeNull()
    expect(buildHoldItems([otc(A, 1), otc(A, 1)])).toBeNull()
    expect(buildHoldItems([otc(A, 1), { product_id: B, quantity: 1, product: { name_ar: 'دواء', requires_prescription: true } }])).toBeNull()
    expect(buildHoldItems([{ product_id: A, quantity: 1, product: { name_ar: 'صنف' } }])).toBeNull()
  })

  it('accepts only an unreserved quote for the exact cart and keeps price and stock counts off the lines', () => {
    const items = [{ product_id: A, quantity: 2 }]
    const quote = parseHoldQuote(quotePayload(), items)
    expect(quote).toEqual({ subtotal: '1500.0000', currency: 'YER', lines: [{ productId: A, quantity: 2, unit: 'علبة', available: true }] })
    expect(parseHoldQuote(quotePayload({ subtotal: '1500.00' }), items)).toBeNull()
    expect(parseHoldQuote(quotePayload({ subtotal: 1500 }), items)).toBeNull()
    expect(parseHoldQuote(quotePayload({ stock_reserved: true }), items)).toBeNull()
    expect(parseHoldQuote(quotePayload({ type: 'order' }), items)).toBeNull()
    expect(parseHoldQuote(quotePayload(), [{ product_id: A, quantity: 3 }])).toBeNull()
    expect(parseHoldQuote(quotePayload(), [{ product_id: B, quantity: 2 }])).toBeNull()
    expect(parseHoldQuote(quotePayload(), [...items, { product_id: B, quantity: 1 }])).toBeNull()
    const out = parseHoldQuote(quotePayload({ items: [{ product_id: A, quantity: 2, available: false }] }), items)
    expect(out && quoteCanBeHeld(out)).toBe(false)
  })

  it('reserves with the quoted subtotal and currency and nothing the customer chose', () => {
    const items = [{ product_id: A, quantity: 2 }]
    const quote = parseHoldQuote(quotePayload(), items)
    expect(quote && buildReserveBody(items, quote, B)).toEqual({
      action: 'reserve', items, request_id: B, expected_subtotal: '1500.0000', currency: 'YER',
    })
  })

  it('confirms a hold only when held, unpaid and not yet expired', () => {
    const now = Date.parse('2026-12-23T00:00:00Z')
    const ok = { reservation_id: 'R-1', status: 'held', expires_at: '2026-12-23T00:30:00Z', payment_confirmed: false }
    expect(parseHeldReservation(ok, now)).toEqual({ reservationId: 'R-1', expiresAt: ok.expires_at })
    expect(parseHeldReservation({ ...ok, status: 'pending' }, now)).toBeNull()
    expect(parseHeldReservation({ ...ok, payment_confirmed: true }, now)).toBeNull()
    expect(parseHeldReservation({ ...ok, payment_confirmed: undefined }, now)).toBeNull()
    expect(parseHeldReservation({ ...ok, expires_at: '2026-12-22T23:00:00Z' }, now)).toBeNull()
    expect(parseHeldReservation({ ...ok, expires_at: 'soon' }, now)).toBeNull()
    expect(parseHeldReservation({ ...ok, reservation_id: '' }, now)).toBeNull()
    expect(parseHeldReservation(null, now)).toBeNull()
  })

  it('reads a status or cancel answer only for the same reservation', () => {
    expect(parseHoldStatus({ reservation_id: 'R-1', status: 'cancelled' }, 'R-1')).toEqual({ status: 'cancelled', expiresAt: null })
    expect(parseHoldStatus({ reservation_id: 'R-1', status: 'something' }, 'R-1')?.status).toBe('unknown')
    expect(parseHoldStatus({ reservation_id: 'R-2', status: 'cancelled' }, 'R-1')).toBeNull()
    expect(parseHoldStatus({ status: 'cancelled' }, 'R-1')).toBeNull()
  })

  it('keeps one request id per user and unchanged cart, and a new one after any change', () => {
    const store = memoryStore()
    const ids = [A, B, '33333333-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444']
    const makeId = () => ids.shift() ?? ''
    const cart = [{ product_id: A, quantity: 2 }]
    const key = holdMemoKey('proj', 'user-1')
    const fp = holdCartFingerprint('user-1', cart)
    const first = ensureHoldRequestId(store, key, fp, makeId)
    expect(ensureHoldRequestId(store, key, fp, makeId)).toBe(first) // retry or reload
    expect(holdCartFingerprint('user-1', [{ product_id: B, quantity: 1 }, ...cart])).toBe(holdCartFingerprint('user-1', [...cart, { product_id: B, quantity: 1 }]))
    const changed = holdCartFingerprint('user-1', [{ product_id: A, quantity: 3 }])
    const second = ensureHoldRequestId(store, key, changed, makeId)
    expect(second).not.toBe(first)
    const otherKey = holdMemoKey('proj', 'user-2')
    expect(otherKey).not.toBe(key)
    expect(ensureHoldRequestId(store, otherKey, holdCartFingerprint('user-2', cart), makeId)).not.toBe(second)
    rememberHeldReservation(store, key, changed, second, { reservationId: 'R-1', expiresAt: '2026-12-23T00:30:00Z' })
    expect(readHoldMemo(store, key)?.reservation?.reservationId).toBe('R-1')
    expect(JSON.stringify(readHoldMemo(store, key))).not.toMatch(/subtotal|price/)
    expect(ensureHoldRequestId(store, key, changed, makeId)).not.toBe(second) // a finished hold is never replayed
  })

  it('stays optional, click-only and price-free on screen, with inquiry mode unchanged', () => {
    expect(RETAIL_CHECKOUT_MODE).toBe('inquiry')
    const panel = readFileSync(new URL('../src/components/store/PharmacyHoldPanel.tsx', import.meta.url), 'utf8')
    const jsx = panel.slice(panel.indexOf('  return (\n    <section'))
    expect(jsx).not.toMatch(/subtotal|currency|price|on_hand|stock_qty/)
    expect(panel).not.toMatch(/useQuery|placeOrder|wa\.me|guestInquiryUrl|service_role|organization_id|warehouse|discount/)
    expect(panel.match(/functions\.invoke\(/g)).toHaveLength(1)
    const effects = panel.slice(panel.indexOf('useEffect(() => {'), panel.indexOf('}, [memoKey])'))
    expect(effects).not.toContain('call(')
    const checkout = readFileSync(new URL('../src/routes/_authenticated/checkout.tsx', import.meta.url), 'utf8')
    expect(checkout).toContain('{user && <PharmacyHoldPanel key={user.id}')
    const cart = readFileSync(new URL('../src/routes/cart.tsx', import.meta.url), 'utf8')
    expect(cart.indexOf('حجز مؤقت من مخزون الصيدلية')).toBeGreaterThan(cart.indexOf('function AccountCart'))
    const guest = readFileSync(new URL('../src/components/store/GuestQuoteCart.tsx', import.meta.url), 'utf8')
    expect(guest).not.toMatch(/pharmacy-hold|حجز مؤقت/)
  })
})
