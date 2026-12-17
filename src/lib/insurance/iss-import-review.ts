/** Review preparation only. Do not use this module to grant a session or write a claim. */
export type InsuranceReviewScope = Readonly<{ organizationId: string; branchId: string }>
type Membership = Readonly<{
  organizationId: string
  status: string
  orgRole: string
  approvedBranchIds: readonly string[]
}>

/** Generic staff/viewer/global-admin flags do not substitute for a local role. */
export function canReviewPrivateDispensing(actor: Membership, row: InsuranceReviewScope): boolean {
  return !!row.organizationId && !!row.branchId && actor.organizationId === row.organizationId &&
    actor.status === 'active' && (actor.orgRole === 'pharmacist' || actor.orgRole === 'manager') &&
    actor.approvedBranchIds.includes(row.branchId)
}

export type IssAgreementCandidate = Readonly<{
  organizationId: string
  branchId: string
  evidence: 'verified_agreement' | 'invoice_only' | 'unverified'
  sourceReference: string
  nativeContractId: string
  nativeDegreeId: string
  beneficiaryClass: 'primary' | 'dependent' | null
  benefitKind: 'medication' | 'medical_service' | null
  interpretation: 'reviewed_percent' | 'unverified_native_ratio'
  insurerCode: string
  insurerName: string
  agreementCode: string
  classCode: string
  validFrom: string
  validTo: string | null
  coveragePercent: number | null
  copayPercent: number | null
}>

function validDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(value + 'T00:00:00Z')
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function percent(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value >= 0 && value <= 100
}

export function reviewIssAgreement(scope: InsuranceReviewScope, row: IssAgreementCandidate) {
  if (!scope.organizationId || !scope.branchId || scope.organizationId !== row.organizationId || scope.branchId !== row.branchId) {
    return { status: 'wrong_scope' as const }
  }
  if (row.evidence !== 'verified_agreement') return { status: 'no_agreement_evidence' as const }
  if (!row.beneficiaryClass || !row.benefitKind || row.interpretation !== 'reviewed_percent') return { status: 'incomplete' as const }
  if ([row.sourceReference, row.nativeContractId, row.nativeDegreeId, row.insurerCode, row.insurerName, row.agreementCode, row.classCode].some((value) => !value.trim()) ||
      !validDay(row.validFrom) || (row.validTo !== null && (!validDay(row.validTo) || row.validTo < row.validFrom)) ||
      !percent(row.coveragePercent) || !percent(row.copayPercent)) return { status: 'incomplete' as const }
  return {
    status: 'ready_for_staff_review' as const,
    agreement: {
      nativeContractId: row.nativeContractId.trim(),
      nativeDegreeId: row.nativeDegreeId.trim(),
      insurerCode: row.insurerCode.trim(),
      insurerName: row.insurerName.trim(),
      agreementCode: row.agreementCode.trim(),
      classCode: row.classCode.trim(),
      validFrom: row.validFrom,
      validTo: row.validTo,
      beneficiaryClass: row.beneficiaryClass,
      benefitKind: row.benefitKind,
      coveragePercent: row.coveragePercent,
      copayPercent: row.copayPercent,
      sourceReference: row.sourceReference.trim(),
    },
  }
}
