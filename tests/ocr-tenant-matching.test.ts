import { describe, expect, it } from 'vitest'
import { assertSingleOcrOrganization, invoiceObservedPrice } from '../src/lib/ocr-tenant-matching'

describe('OCR tenant and price guard', () => {
  const organization = 'org-a'
  it('accepts exactly one matching active membership', () => {
    expect(assertSingleOcrOrganization([{ organization_id: organization }], organization)).toBe(organization)
  })
  const rejected: Array<{ label: string; memberships: Array<{ organization_id: string }> | null }> = [
    { label: 'missing', memberships: null },
    { label: 'empty', memberships: [] },
    { label: 'foreign', memberships: [{ organization_id: 'org-b' }] },
    { label: 'ambiguous', memberships: [{ organization_id: organization }, { organization_id: 'org-b' }] },
  ]
  for (const { label, memberships } of rejected) {
    it('rejects ' + label + ' membership', () => {
      expect(() => assertSingleOcrOrganization(memberships, organization)).toThrow()
    })
  }
  it('rejects a missing expected organization', () => {
    expect(() => assertSingleOcrOrganization([{ organization_id: '' }], '')).toThrow()
  })
  it('preserves observed invoice pricing without assigning the regulated price', () => {
    expect(invoiceObservedPrice(12.5)).toEqual({ _observed_selling_price: 12.5 })
    expect(invoiceObservedPrice(null)).toEqual({ _observed_selling_price: null })
    expect(invoiceObservedPrice(12.5)).not.toHaveProperty('sbdma_official_price')
  })
})
