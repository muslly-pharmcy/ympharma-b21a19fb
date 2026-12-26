import { readFileSync } from 'node:fs'
import { diagnosticPhase } from '../src/lib/admin/diagnostic-status'
import { describe, expect, it } from 'vitest'
import { RETAIL_CHECKOUT_MODE, assertRetailCheckoutEnabled, buildCheckoutInquiryNames } from '../src/lib/checkout-policy'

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
    expect(source).toContain("queryKey: ['cart', 'items', user?.id]")
    expect(source).toContain('ready && inquiry')
    expect(source).not.toMatch(/sbdma_official_price|placeOrder|openWhatsAppOrder|paymentMethodCode|customerName/)
  })
  it('rejects whole carts with missing or restricted products and does not truncate the list', () => {
    const allowed = { product: { name_ar: 'صنف أ', requires_prescription: false } }
    expect(buildCheckoutInquiryNames([allowed, allowed], 1)).toEqual(['صنف أ'])
    expect(buildCheckoutInquiryNames([allowed, { product: null }], 20)).toBeNull()
    expect(buildCheckoutInquiryNames([allowed, { product: { name_ar: 'صنف ب', requires_prescription: true } }], 20)).toBeNull()
    expect(buildCheckoutInquiryNames([allowed, { product: { name_ar: 'صنف ب' } }], 20)).toBeNull()
    expect(buildCheckoutInquiryNames([allowed, { product: { name_ar: 'صنف ب', requires_prescription: false } }], 1)).toBeNull()
    expect(buildCheckoutInquiryNames([], 20)).toBeNull()
  })
  it('shows inquiry instead of numerical prices on the account cart', () => {
    const source = readFileSync(new URL('../src/routes/cart.tsx', import.meta.url), 'utf8')
    expect(source).not.toContain('sbdma_official_price')
    expect(source).toContain('السعر والتوفر بالاستفسار')
  })
  it('does not use a stock-writing function as an admin health check', () => {
    for (const path of ['titanos', 'phoenix']) {
      const source = readFileSync(new URL('../src/lib/admin/' + path + '.functions.ts', import.meta.url), 'utf8')
      expect(source).not.toMatch(/\.rpc\s*\(\s*['"]checkout_cart_fefo/)
      expect(source).toContain("readDiagnosticPhase(context,'fefo')")
      expect(source).not.toMatch(/\.insert\(|\.update\(|ensure_user_organization/)
    }
    expect(diagnosticPhase('fefo')).toMatchObject({status:'not_tested'})
  })
})
