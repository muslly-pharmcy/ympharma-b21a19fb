// The catalog owner's current policy is inquiry-only. A listed reference price
// (SBDMA) and stock-lot price are not a confirmed retail quote. Reopening
// checkout requires a separately reviewed atomic quote/stock contract.
export const RETAIL_CHECKOUT_MODE: 'inquiry' | 'retail' = 'inquiry'

export function assertRetailCheckoutEnabled(mode: 'inquiry' | 'retail' = RETAIL_CHECKOUT_MODE): void {
  if (mode === 'inquiry') {
    throw new Error('إتمام الشراء غير متاح قبل تأكيد السعر والتوفر مع الصيدلية.')
  }
}
