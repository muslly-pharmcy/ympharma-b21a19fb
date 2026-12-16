import { cleanInquiryName } from './guest-inquiry'

// Retail orders are disabled until a confirmed quote can be bound to inventory.
export const RETAIL_CHECKOUT_MODE: 'inquiry' | 'retail' = 'inquiry'

export function assertRetailCheckoutEnabled(mode: 'inquiry' | 'retail' = RETAIL_CHECKOUT_MODE): void {
  if (mode === 'inquiry') {
    throw new Error('إتمام الشراء غير متاح قبل تأكيد السعر والتوفر مع الصيدلية.')
  }
}

type InquiryRow = {
  product?: { name_ar?: string | null; requires_prescription?: boolean | null } | null
}

export function buildCheckoutInquiryNames(rows: readonly InquiryRow[], maxNames: number): string[] | null {
  if (!rows.length) return null
  const names = new Set<string>()
  for (const row of rows) {
    if (row.product?.requires_prescription !== false) return null
    const name = cleanInquiryName(row.product.name_ar)
    if (!name) return null
    names.add(name)
    if (names.size > maxNames) return null
  }
  return [...names]
}
