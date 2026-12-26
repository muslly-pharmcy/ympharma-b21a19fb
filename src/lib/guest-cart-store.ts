import { PUBLIC_BACKEND } from '../../config/public-backend.ts'
import { allowsDirectProductInquiryCart } from './public-product-presentation'

export type GuestLine = Readonly<{ productId: string; quantity: number }>
export const MAX_GUEST_LINES = 20
const KEY = 'muslly:' + PUBLIC_BACKEND.projectId + ':guest-quote:v1'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const EMPTY_GUEST_LINES: readonly GuestLine[] = Object.freeze([])
let lines = EMPTY_GUEST_LINES
let hydrated = false
const listeners = new Set<() => void>()

export function decodeGuestLines(raw: string | null): readonly GuestLine[] {
  if (!raw || raw.length > 4096) return EMPTY_GUEST_LINES
  try {
    const input: unknown = JSON.parse(raw)
    if (!Array.isArray(input) || input.length > MAX_GUEST_LINES)
      return EMPTY_GUEST_LINES
    const seen = new Set<string>()
    const valid: GuestLine[] = []
    for (const x of input) {
      if (
        !x ||
        typeof x !== 'object' ||
        typeof x.productId !== 'string' ||
        !uuid.test(x.productId) ||
        !Number.isInteger(x.quantity) ||
        x.quantity < 1 ||
        x.quantity > 99
      )
        continue
      const id = x.productId.toLowerCase()
      if (seen.has(id)) continue
      seen.add(id)
      valid.push({ productId: id, quantity: x.quantity })
    }
    return valid
  } catch {
    return EMPTY_GUEST_LINES
  }
}

export function getGuestLines() {
  if (typeof window === 'undefined') return EMPTY_GUEST_LINES
  if (!hydrated) {
    hydrated = true
    try {
      lines = decodeGuestLines(window.sessionStorage.getItem(KEY))
    } catch {
      // Private/restricted browser contexts can still keep an in-memory list.
    }
  }
  return lines
}

export function subscribeGuestLines(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function save(next: readonly GuestLine[]) {
  if (typeof window === 'undefined') return
  lines = next
  try {
    if (next.length) window.sessionStorage.setItem(KEY, JSON.stringify(next))
    else window.sessionStorage.removeItem(KEY)
  } catch {
    /* optional session persistence */
  }
  for (const fn of listeners) fn()
}

export function addGuestLine(product: {
  id: string
  requires_prescription?: boolean | null
}): boolean {
  if (
    typeof window === 'undefined' ||
    typeof product.id !== 'string' ||
    !uuid.test(product.id) ||
    !allowsDirectProductInquiryCart(product.requires_prescription, product.id)
  )
    return false
  const current = getGuestLines()
  const id = product.id.toLowerCase()
  const found = current.find((x) => x.productId === id)
  if (found) {
    if (found.quantity >= 99) return false
    save(
      current.map((x) =>
        x === found ? { ...x, quantity: x.quantity + 1 } : x,
      ),
    )
  } else {
    if (current.length >= MAX_GUEST_LINES) return false
    save([...current, { productId: id, quantity: 1 }])
  }
  return true
}

export function changeGuestLine(id: string, quantity: number) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99) return
  const current = getGuestLines()
  if (!current.some((x) => x.productId === id)) return
  save(
    quantity === 0
      ? current.filter((x) => x.productId !== id)
      : current.map((x) => (x.productId === id ? { ...x, quantity } : x)),
  )
}

export function clearGuestLines() {
  getGuestLines()
  save(EMPTY_GUEST_LINES)
}
