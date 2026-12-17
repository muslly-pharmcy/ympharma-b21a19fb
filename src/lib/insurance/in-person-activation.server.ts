import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

/** Server-side primitive only. No public endpoint, persistence, or user creation. */
export type ActivationScope = Readonly<{
  organizationId: string
  issuerId: string
  beneficiaryId: string
}>

export type ActivationRecord = Readonly<{
  version: 1
  verifier: string
  issuedAtMs: number
  expiresAtMs: number
}>

const MAX_AGE_MS = 10 * 60_000
const PROOF_PATTERN = /^[A-Za-z0-9_-]{24}$/
const VERIFIER_PATTERN = /^[a-f0-9]{64}$/

function validScope(scope: ActivationScope) {
  return [scope.organizationId, scope.issuerId, scope.beneficiaryId].every(
    (value) => typeof value === 'string' && value.length > 0 && value.length <= 160 && value.trim() === value,
  )
}

function digest(
  key: Uint8Array, scope: ActivationScope, proof: string, issuedAtMs: number, expiresAtMs: number,
) {
  return createHmac('sha256', key).update(JSON.stringify([
    'insurance/in-person-activation:v1',
    scope.organizationId, scope.issuerId, scope.beneficiaryId, issuedAtMs, expiresAtMs, proof,
  ])).digest()
}

/** Only staff with an independently verified scope may ultimately call this. */
export function issueInPersonActivation(key: Uint8Array, scope: ActivationScope, nowMs: number) {
  if (key.length < 32 || !validScope(scope) || !Number.isSafeInteger(nowMs) || nowMs < 0 ||
      !Number.isSafeInteger(nowMs + MAX_AGE_MS)) {
    throw new Error('Invalid activation issuer configuration')
  }
  const proof = randomBytes(18).toString('base64url')
  const expiresAtMs = nowMs + MAX_AGE_MS
  const record: ActivationRecord = {
    version: 1,
    issuedAtMs: nowMs,
    expiresAtMs,
    verifier: digest(key, scope, proof, nowMs, expiresAtMs).toString('hex'),
  }
  return { proof, record }
}

/**
 * Verifies the proof only. A real redemption must also atomically consume the
 * pending record and bind the account in one approved server-side transaction.
 * Do not grant a session with this function alone.
 */
export function activationProofMatches(
  key: Uint8Array, scope: ActivationScope, candidate: string, record: ActivationRecord, nowMs: number,
): boolean {
  if (key.length < 32 || !validScope(scope) || record.version !== 1 ||
      !PROOF_PATTERN.test(candidate) || !VERIFIER_PATTERN.test(record.verifier) ||
      !Number.isSafeInteger(nowMs) || !Number.isSafeInteger(record.issuedAtMs) ||
      !Number.isSafeInteger(record.expiresAtMs) || record.issuedAtMs < 0 ||
      nowMs < record.issuedAtMs || nowMs >= record.expiresAtMs ||
      record.expiresAtMs - record.issuedAtMs !== MAX_AGE_MS) return false
  return timingSafeEqual(
    Buffer.from(record.verifier, 'hex'),
    digest(key, scope, candidate, record.issuedAtMs, record.expiresAtMs),
  )
}
