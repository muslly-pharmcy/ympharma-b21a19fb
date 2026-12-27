import { describe, expect, it } from 'vitest'
import { AiError, aiUserMessage, classifyAiFailure, classifyThrownAi, isRetryableAiError, shouldFailoverAiError, type AiErrorClass } from '../src/lib/ai/error-classify'
import { ProviderAdmissionRequired } from '../src/lib/ai/runtime/provider-admission-hold'

describe('provider admission hold is terminal, not an upstream outage', () => {
  it('recognizes the actual typed hold, never retries or fails over, and returns truthful Arabic', () => {
    const klass = classifyThrownAi(new ProviderAdmissionRequired())
    expect(klass).toBe('provider_admission_required')
    expect(isRetryableAiError(klass)).toBe(false)
    expect(shouldFailoverAiError(klass)).toBe(false)
    expect(aiUserMessage(klass)).toContain('لم يُنفّذ الطلب')
    expect(aiUserMessage(klass)).not.toMatch(/أعد المحاولة|حاول مرة أخرى|تم إبلاغ/)
  })
  it('does not trust an untyped provider code or copied error name', () => {
    expect(classifyThrownAi({ name: 'ProviderAdmissionRequired', code: 'provider_admission_required' })).toBe('upstream')
    expect(classifyThrownAi({ name: 'ProviderAdmissionRequired', code: 'provider_admission_required', status: 429 })).toBe('rate_limited')
  })
  it('does not claim any team was actually notified in credential or billing messages', () => {
    for (const klass of ['missing_key', 'unauthorized', 'forbidden', 'no_credit'] as const) {
      expect(aiUserMessage(klass)).not.toContain('تم إبلاغ')
      expect(aiUserMessage(klass)).toContain('راجع الفريق')
    }
  })
  it.each([
    [401, '', 'unauthorized'], [402, '', 'no_credit'], [403, '', 'forbidden'],
    [429, 'quota', 'no_credit'], [429, '', 'rate_limited'], [500, '', 'upstream'],
    [400, '', 'invalid_request'], [200, 'billing_hard_limit', 'no_credit'],
  ] as const)('preserves status %s / %s mapping to %s', (status, detail, expected) => {
    expect(classifyAiFailure(status, detail)).toBe(expected)
  })
  it.each([
    [new Error('fetch failed'), 'network'], [new Error('invalid api key'), 'unauthorized'],
    [new Error('rate limit'), 'rate_limited'], [new Error('no object generated'), 'malformed'],
    [{ name: 'AbortError' }, 'aborted'], [new Error('unknown'), 'upstream'],
    [new AiError('missing_key', 'synthetic', 500, 'id'), 'missing_key'],
  ] as const)('preserves thrown error %j classification', (error, expected) => {
    expect(classifyThrownAi(error)).toBe(expected)
  })
  it('preserves exact old retry/failover sets and adds only a terminal hold', () => {
    const all: AiErrorClass[] = ['missing_key','unauthorized','forbidden','rate_limited','invalid_request','upstream','network','aborted','no_credit','malformed','provider_admission_required']
    expect(all.filter(isRetryableAiError)).toEqual(['rate_limited','upstream','network'])
    expect(all.filter(shouldFailoverAiError)).toEqual(['missing_key','unauthorized','forbidden','no_credit'])
  })
})
