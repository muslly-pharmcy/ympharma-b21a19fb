import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  addGuestLine,
  changeGuestLine,
  clearGuestLines,
  decodeGuestLines,
  getGuestLines,
} from '../src/lib/guest-cart-store'

const id = '86d6fb1a-f6e4-49a4-ad77-83cc0ab45fb3'
const otc = { id, requires_prescription: false }

function browser() {
  const data = new Map<string, string>()
  vi.stubGlobal('window', {
    sessionStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => data.set(k, v),
      removeItem: (k: string) => data.delete(k),
    },
  })
  return data
}
afterEach(() => {
  clearGuestLines()
  vi.unstubAllGlobals()
})

describe('guest quote list', () => {
  it('never copies prices, names or prescription fields from stored values', () => {
    const raw = JSON.stringify([
      {
        productId: id,
        quantity: 2,
        price: 890,
        name: 'demo',
        prescription: 'ignore',
      },
    ])
    expect(decodeGuestLines(raw)).toEqual([{ productId: id, quantity: 2 }])
  })
  it('rejects malformed JSON, invalid quantities, and duplicates', () => {
    expect(decodeGuestLines('{')).toEqual([])
    expect(
      decodeGuestLines(
        JSON.stringify([
          { productId: id, quantity: 0 },
          { productId: id, quantity: 100 },
          { productId: id.toUpperCase(), quantity: 1 },
          { productId: id, quantity: 2 },
          { productId: 'not-an-id', quantity: 1 },
        ]),
      ),
    ).toEqual([{ productId: id, quantity: 1 }])
  })
  it('does not add prescription-required or unknown items', () => {
    browser()
    expect(addGuestLine({ id, requires_prescription: true })).toBe(false)
    expect(addGuestLine({ id })).toBe(false)
    expect(getGuestLines()).toEqual([])
  })
  it('adds, increments, changes, and deletes without storing product details', () => {
    const data = browser()
    expect(addGuestLine(otc)).toBe(true)
    expect(addGuestLine(otc)).toBe(true)
    expect([...data.values()]).toEqual([
      JSON.stringify([{ productId: id, quantity: 2 }]),
    ])
    changeGuestLine(id, 99)
    expect(addGuestLine(otc)).toBe(false)
    changeGuestLine(id, 0)
    expect(data.size).toBe(0)
  })
})
