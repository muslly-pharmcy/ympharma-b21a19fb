import { expect, test } from 'vitest'
import { canReviewPrivateDispensing, reviewIssAgreement, type IssAgreementCandidate } from '../src/lib/insurance/iss-import-review'

const scope = { organizationId: 'mock-org', branchId: 'mock-branch' }
const member = { organizationId: 'mock-org', status: 'active', approvedBranchIds: ['mock-branch'] }
const contract: IssAgreementCandidate = {
  ...scope, evidence: 'verified_agreement', sourceReference: 'synthetic-reference',
  nativeContractId: 'native-contract-20', nativeDegreeId: 'native-tier-400',
  insurerCode: '001', insurerName: 'Mock insurer', agreementCode: '002', classCode: '03',
  beneficiaryClass: 'primary', benefitKind: 'medication', interpretation: 'reviewed_percent',
  validFrom: '2026-01-01', validTo: '2026-12-31', coveragePercent: 70, copayPercent: 30,
}

test('only authorized active pharmacist or manager in the same organization and branch may review', () => {
  for (const orgRole of ['pharmacist', 'manager']) expect(canReviewPrivateDispensing({ ...member, orgRole }, scope)).toBe(true)
  for (const orgRole of ['staff', 'viewer', 'admin', 'superadmin', 'owner']) expect(canReviewPrivateDispensing({ ...member, orgRole }, scope)).toBe(false)
  expect(canReviewPrivateDispensing({ ...member, orgRole: 'pharmacist', status: 'suspended' }, scope)).toBe(false)
  expect(canReviewPrivateDispensing({ ...member, orgRole: 'manager', approvedBranchIds: [] }, scope)).toBe(false)
  expect(canReviewPrivateDispensing({ ...member, orgRole: 'manager', organizationId: 'other' }, scope)).toBe(false)
})

test('contract coverage is a review proposal, never inferred from a claim or one dispensing record', () => {
  expect(reviewIssAgreement(scope, { ...contract, evidence: 'invoice_only' }).status).toBe('no_agreement_evidence')
  expect(reviewIssAgreement(scope, { ...contract, branchId: 'other' }).status).toBe('wrong_scope')
  expect(reviewIssAgreement(scope, { ...contract, beneficiaryClass: null }).status).toBe('incomplete')
  expect(reviewIssAgreement(scope, { ...contract, interpretation: 'unverified_native_ratio' }).status).toBe('incomplete')
  expect(reviewIssAgreement(scope, { ...contract, nativeContractId: '' }).status).toBe('incomplete')
  expect(reviewIssAgreement(scope, { ...contract, coveragePercent: null }).status).toBe('incomplete')
  expect(reviewIssAgreement(scope, { ...contract, validFrom: '2026-02-29' }).status).toBe('incomplete')
  expect(reviewIssAgreement(scope, contract)).toMatchObject({ status: 'ready_for_staff_review', agreement: { insurerCode: '001', agreementCode: '002', classCode: '03' } })
})
