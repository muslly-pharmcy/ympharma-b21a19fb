/**
 * Internal review only. This function is not an authorization gate or a route.
 * Callers must supply a linkage independently verified against the issuer
 * and source; browser input must never choose organization or beneficiary.
 */
export type VerifiedInvoiceScope = {
  organizationId: string
  issuerId: string
  beneficiaryId: string
}

export type DispensedLine = {
  sourceLineId: string
  recordedName: string
  quantity: number
  unit: string
}

export type IssInvoiceSnapshot = VerifiedInvoiceScope & {
  sourceInvoiceId: string
  dispensedAt: string | null
  status: 'dispensed_confirmed' | 'pending' | 'cancelled' | 'unknown'
  lines: readonly DispensedLine[]
}

export type LastDispensedSummary =
  | { status: 'not_available' | 'needs_review' }
  | { status: 'prepared'; sourceInvoiceId: string; dispensedAt: string; lines: Omit<DispensedLine, 'sourceLineId'>[] }

export function prepareLastDispensedSummary(
  scope: VerifiedInvoiceScope,
  invoices: readonly IssInvoiceSnapshot[],
): LastDispensedSummary {
  if (!scope.organizationId || !scope.issuerId || !scope.beneficiaryId) return { status: 'needs_review' }
  const matching = invoices.filter((row) =>
    row.organizationId === scope.organizationId && row.issuerId === scope.issuerId &&
    row.beneficiaryId === scope.beneficiaryId,
  )
  if (matching.some((row) => row.status === 'unknown')) return { status: 'needs_review' }
  const eligible = matching.filter((row) => row.status === 'dispensed_confirmed')
  if (!eligible.length) return { status: 'not_available' }
  const dated = eligible.map((row) => ({ row, time: row.dispensedAt ? Date.parse(row.dispensedAt) : NaN }))
  if (dated.some(({ row, time }) => !row.sourceInvoiceId || !Number.isFinite(time))) return { status: 'needs_review' }
  dated.sort((a, b) => b.time - a.time)
  const first = dated[0]
  if (!first || dated[1]?.time === first.time) return { status: 'needs_review' }
  const selected = first.row
  const ids = new Set(selected.lines.map((line) => line.sourceLineId))
  if (!selected.dispensedAt || selected.lines.length === 0 || ids.size !== selected.lines.length ||
      selected.lines.some((line) => !line.sourceLineId || !line.recordedName.trim() || !line.unit.trim() ||
        !Number.isFinite(line.quantity) || line.quantity <= 0)) return { status: 'needs_review' }
  return {
    status: 'prepared',
    sourceInvoiceId: selected.sourceInvoiceId,
    dispensedAt: selected.dispensedAt,
    lines: selected.lines.map(({ recordedName, quantity, unit }) => ({ recordedName, quantity, unit })),
  }
}
