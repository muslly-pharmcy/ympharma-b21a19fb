// Channel availability is not the raw physical inventory balance.
// No verified sale-unit/warehouse mapping is active for this legacy view.
export const STORE_AVAILABILITY_LABEL = 'يلزم تأكيد الصيدلية للتوفر'
export function holdStoreAvailability<T extends object>(row: T): T & { stock_balance: null; availability_status: 'requires_confirmation' } {
  return { ...row, stock_balance: null, availability_status: 'requires_confirmation' }
}
