import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RETAIL_CHECKOUT_MODE, assertRetailCheckoutEnabled } from '../src/lib/checkout-policy'

describe('inquiry-only checkout', () => {
  it('blocks transaction mode under the current owner policy', () => {
    expect(RETAIL_CHECKOUT_MODE).toBe('inquiry')
    expect(() => assertRetailCheckoutEnabled()).toThrow('تأكيد السعر والتوفر')
  })
  it('stops before the atomic order and inventory action', () => {
    const source = readFileSync(new URL('../src/lib/storefront.functions.ts', import.meta.url), 'utf8')
    const client = source.slice(source.indexOf('export const placeOrder'), source.indexOf('// ---------- Authenticated: my orders'))
    expect(client.indexOf('assertRetailCheckoutEnabled()')).toBeGreaterThan(0)
    expect(client.indexOf('assertRetailCheckoutEnabled()')).toBeLessThan(client.indexOf("'checkout_cart_fefo'"))
  })
  it('renders names-only inquiry without a zero-price fallback, payment, or order creation', () => {
    const source = readFileSync(new URL('../src/routes/_authenticated/checkout.tsx', import.meta.url), 'utf8')
    expect(source).toContain('guestInquiryUrl(products)')
    expect(source).not.toMatch(/sbdma_official_price|placeOrder|openWhatsAppOrder|paymentMethodCode|customerName/)
  })
})
