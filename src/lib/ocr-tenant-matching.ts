// Fail closed while legacy OCR jobs lack a persistent organization_id.
export function assertSingleOcrOrganization(
  memberships: readonly { organization_id: string }[] | null,
  expected: string,
): string {
  if (!expected || memberships?.length !== 1 ||
      memberships[0]?.organization_id !== expected) {
    throw new Error('Cannot establish a single active OCR organization')
  }
  return expected
}

// An observed invoice selling price is not an official regulated price.
export function invoiceObservedPrice(sellingPrice: number | null) {
  return { _observed_selling_price: sellingPrice }
}
