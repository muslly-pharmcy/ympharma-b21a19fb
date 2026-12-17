import { expect, test } from 'vitest'
import { prepareLastDispensedSummary, type IssInvoiceSnapshot } from '../src/lib/insurance/latest-dispensed-summary'

const scope = { organizationId: 'synthetic-org', issuerId: 'synthetic-issuer', beneficiaryId: 'synthetic-member' }
const fixture: IssInvoiceSnapshot = {
  ...scope, sourceInvoiceId: 'fixture-01', dispensedAt: '2026-12-01T09:00:00+03:00',
  status: 'dispensed_confirmed', lines: [{ sourceLineId: 'line-1', recordedName: 'Mock item', quantity: 2, unit: 'pack' }],
}

test('latest summary uses a confirmed source, rejects unrelated members and excludes pending requests', () => {
  const prepared = prepareLastDispensedSummary(scope, [
    fixture,
    { ...fixture, sourceInvoiceId: 'fixture-02', dispensedAt: '2026-12-02T09:00:00+03:00', status: 'pending' },
    { ...fixture, beneficiaryId: 'unrelated', sourceInvoiceId: 'fixture-03', dispensedAt: '2026-12-03T09:00:00+03:00' },
    { ...fixture, issuerId: 'unrelated', sourceInvoiceId: 'fixture-04', dispensedAt: '2026-12-04T09:00:00+03:00' },
    { ...fixture, organizationId: 'unrelated', sourceInvoiceId: 'fixture-05', dispensedAt: '2026-12-05T09:00:00+03:00' },
  ])
  expect(prepared).toEqual({ status: 'prepared', sourceInvoiceId: 'fixture-01', dispensedAt: fixture.dispensedAt, lines: [{ recordedName: 'Mock item', quantity: 2, unit: 'pack' }] })
})

test('ambiguous, invalid and incomplete source records stay in review', () => {
  expect(prepareLastDispensedSummary(scope, [fixture, { ...fixture, sourceInvoiceId: 'tie' }]).status).toBe('needs_review')
  expect(prepareLastDispensedSummary(scope, [{ ...fixture, dispensedAt: null }]).status).toBe('needs_review')
  expect(prepareLastDispensedSummary(scope, [{ ...fixture, status: 'unknown' }]).status).toBe('needs_review')
  expect(prepareLastDispensedSummary(scope, [{ ...fixture, lines: [] }]).status).toBe('needs_review')
  expect(prepareLastDispensedSummary(scope, [{ ...fixture, status: 'cancelled' }]).status).toBe('not_available')
})
