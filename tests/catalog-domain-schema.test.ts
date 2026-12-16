import { describe, expect, it } from 'vitest'
import { catalogProductSchema, catalogStatusSchema } from '@/domain/catalog/schemas'

const sample = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  organization_id: null, category_id: null,
  name_ar: 'صنف اختبار اصطناعي', name_en: null, generic_name: null, brand: null,
  manufacturer: null, barcode: null, active_ingredients: [], dosage_form: null,
  strength: null, description_ar: null, description_en: null, metadata: {},
  status: 'approved', is_public: true, verified_at: null,
  created_at: '2026-12-16T00:00:00Z', updated_at: '2026-12-16T00:00:00Z',
}
describe('Catalog schema clinical safety defaults', () => {
  it('accepts the actual database review status', () => {
    expect(catalogStatusSchema.parse('pending_review')).toBe('pending_review')
    expect(catalogStatusSchema.safeParse('pending').success).toBe(false)
  })
  it('does not interpret missing prescription status as OTC', () => {
    expect(catalogProductSchema.parse(sample).requires_prescription).toBe(true)
  })
  it('preserves an explicitly recorded classification without inventing one', () => {
    expect(catalogProductSchema.parse({ ...sample, requires_prescription: false }).requires_prescription).toBe(false)
    expect(catalogProductSchema.parse({ ...sample, requires_prescription: true }).requires_prescription).toBe(true)
  })
})
