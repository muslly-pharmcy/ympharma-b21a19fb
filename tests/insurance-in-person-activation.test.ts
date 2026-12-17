import { expect, test } from 'vitest'
import { activationProofMatches, issueInPersonActivation } from '../src/lib/insurance/in-person-activation.server'

const key = new Uint8Array(32).fill(3) // fixture only
const scope = { organizationId: 'demo-org', issuerId: 'demo-issuer', beneficiaryId: 'demo-member' }
const now = 1_800_000_000_000

test('issues distinct opaque proofs, keeps plaintext out of records and rejects 123', () => {
  const issue = issueInPersonActivation(key, scope, now)
  const other = issueInPersonActivation(key, scope, now)
  expect(issue.proof).toMatch(/^[A-Za-z0-9_-]{24}$/)
  expect(issue.proof).not.toBe(other.proof)
  expect(JSON.stringify(issue.record)).not.toContain(issue.proof)
  expect(JSON.stringify(issue.record)).not.toContain(scope.beneficiaryId)
  expect(activationProofMatches(key, scope, issue.proof, issue.record, now)).toBe(true)
  expect(activationProofMatches(key, scope, '123', issue.record, now)).toBe(false)
})

test('rejects expiration, another member, another organization, another key and edited validity', () => {
  const { record, proof } = issueInPersonActivation(key, scope, now)
  expect(activationProofMatches(key, scope, proof, record, record.expiresAtMs)).toBe(false)
  expect(activationProofMatches(key, { ...scope, beneficiaryId: 'other' }, proof, record, now)).toBe(false)
  expect(activationProofMatches(key, { ...scope, organizationId: 'other' }, proof, record, now)).toBe(false)
  expect(activationProofMatches(new Uint8Array(32).fill(4), scope, proof, record, now)).toBe(false)
  expect(activationProofMatches(key, scope, proof, { ...record, issuedAtMs: now + 1000, expiresAtMs: record.expiresAtMs + 1000 }, now + 1000)).toBe(false)
  expect(() => issueInPersonActivation(new Uint8Array(8), scope, now)).toThrow()
})
