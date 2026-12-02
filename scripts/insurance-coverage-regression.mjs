// Run with Node >=22.18: node --test scripts/insurance-coverage-regression.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluateCoverage, isDateOnly } from '../src/domain/insurance/coverage-eligibility.ts'
const date = '2026-12-02'
const org = 'org-a'
const provider = { organization_id: org, is_active: true }
const plan = { id: 'plan', organization_id: org, provider_id: 'provider', code: 'P', name: 'Plan',
  tier: null, copay_percent: 10, coverage_percent: 90, deductible: 0,
  effective_from: null, effective_to: null, is_active: true, provider }
const row = { id: 'policy', organization_id: org, priority: 'primary', policy_number: 'TEST',
  status: 'active', valid_from: null, valid_to: null, plan }
const check = (overrides) => evaluateCoverage([{ ...row, ...overrides }], org, date)
test('active local plan and provider are eligible', () => assert.equal(check({}).eligible, true))
test('policy dates are inclusive', () => assert.equal(check({ valid_from: date, valid_to: date }).eligible, true))
test('expired policy is ineligible', () => assert.equal(check({ valid_to: '2026-12-01' }).eligible, false))
test('future policy is ineligible', () => assert.equal(check({ valid_from: '2026-12-03' }).eligible, false))
test('inactive policy is ineligible', () => assert.equal(check({ status: 'inactive' }).eligible, false))
test('inactive plan is ineligible', () => assert.equal(check({ plan: { ...plan, is_active: false } }).eligible, false))
test('expired plan is ineligible', () => assert.equal(check({ plan: { ...plan, effective_to: '2026-12-01' } }).eligible, false))
test('future plan is ineligible', () => assert.equal(check({ plan: { ...plan, effective_from: '2026-12-03' } }).eligible, false))
test('plan dates are inclusive', () => assert.equal(check({ plan: { ...plan, effective_from: date, effective_to: date } }).eligible, true))
test('missing plan is ineligible', () => assert.equal(check({ plan: null }).eligible, false))
test('inactive provider is ineligible', () => assert.equal(check({ plan: { ...plan, provider: { ...provider, is_active: false } } }).eligible, false))
test('missing provider is ineligible and plan redacted', () => {
  const r = check({ plan: { ...plan, provider: null } }); assert.equal(r.eligible, false); assert.equal(r.matches[0].plan, null)
})
test('foreign plan is redacted', () => {
  const r = check({ plan: { ...plan, organization_id: 'org-b' } }); assert.equal(r.eligible, false); assert.equal(r.matches[0].plan, null)
})
test('foreign provider is redacted', () => {
  const r = check({ plan: { ...plan, provider: { ...provider, organization_id: 'org-b' } } }); assert.equal(r.eligible, false); assert.equal(r.matches[0].plan, null)
})
test('foreign policy is omitted', () => assert.deepEqual(check({ organization_id: 'org-b' }), { eligible: false, matches: [] }))
test('invalid dates fail closed', () => {
  for (const value of ['', '2026-02-29', '2026-04-31', '2026-12-2', '2026-12-02T00:00:00Z', '0000-01-01', null]) assert.equal(isDateOnly(value), false)
  assert.equal(isDateOnly('2024-02-29'), true)
  assert.throws(() => evaluateCoverage([row], org, '2026-02-29'), /Invalid coverage date/)
  assert.equal(check({ valid_from: '' }).eligible, false)
  assert.equal(check({ plan: { ...plan, effective_to: 'bad' } }).eligible, false)
})
test('safe local plan omits provider internals', () => assert.equal('provider' in check({}).matches[0].plan, false))
test('empty results are ineligible', () => assert.deepEqual(evaluateCoverage([], org, date), { eligible: false, matches: [] }))
test('one valid policy is sufficient, invalid ones do not become eligible', () => {
  const r = evaluateCoverage([{ ...row, status: 'expired' }, row], org, date)
  assert.equal(r.eligible, true); assert.deepEqual(r.matches.map(x => x.eligible), [false, true])
})
