import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiCallOptions } from '../src/lib/ai/provider.server'

const fixture = vi.hoisted(() => ({
  fetch: vi.fn(async () => { throw new Error('NETWORK MUST NOT RUN') }),
  telemetry: vi.fn(),
  sdk: vi.fn(),
}))
vi.mock('@ai-sdk/openai-compatible', () => ({ createOpenAICompatible: fixture.sdk }))
vi.mock('../src/lib/ai/observability.server', () => ({ recordAiCall: fixture.telemetry }))
import { callOpenAi, verifyOpenAiConnection, AiError } from '../src/lib/ai/provider.server'
import { createLovableAiGatewayProvider } from '../src/lib/ai/gateway.server'
import { ProviderAdmissionRequired } from '../src/lib/ai/runtime/provider-admission-hold'

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', fixture.fetch)
  vi.stubEnv('OPENAI_API_KEY', 'synthetic-no-provider-access')
  vi.stubEnv('LOVABLE_API_KEY', 'synthetic-no-gateway-access')
})
afterEach(() => {
  try {
    expect(fixture.fetch).not.toHaveBeenCalled()
    expect(fixture.telemetry).not.toHaveBeenCalled()
    expect(fixture.sdk).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  }
})
describe('central external AI admission hold', () => {
  const opts: AiCallOptions = {
    model: 'synthetic-model',
    input: [{ role: 'user', content: 'SYNTHETIC ONLY' }],
    correlationId: 'synthetic-correlation',
  }
  it.each(['openai', 'gateway'] as const)('denies %s even with credentials, max retries and output bound', async backend => {
    await expect(callOpenAi({ ...opts, backend, maxRetries: 8, maxOutputTokens: 10 })).rejects.toBeInstanceOf(ProviderAdmissionRequired)
  })
  it('does not inspect caller properties or a revoked proxy', async () => {
    let reads = 0
    const proxy = new Proxy(opts, { get() { reads++; throw new Error('unexpected option read') } })
    await expect(callOpenAi(proxy)).rejects.toMatchObject({ code: 'provider_admission_required' })
    expect(reads).toBe(0)
    const revoked = Proxy.revocable(opts, {})
    revoked.revoke()
    await expect(callOpenAi(revoked.proxy)).rejects.toBeInstanceOf(ProviderAdmissionRequired)
  })
  it('reports an explicitly held probe, not a successful connection or actual upstream failure', async () => {
    const result = await verifyOpenAiConnection('synthetic-probe')
    expect(result).toEqual({ ok: false, errorClass: 'provider_admission_required' })
  })
  it('does not construct the SDK provider or inspect a non-string run identifier', () => {
    let reads = 0
    const fake = { trim() { reads++; throw new Error('unexpected run ID read') } } as unknown as string
    expect(() => createLovableAiGatewayProvider('synthetic-key', fake)).toThrow(ProviderAdmissionRequired)
    expect(reads).toBe(0)
  })
  it('keeps the existing pure AiError export for callers without authorizing transport', () => {
    expect(new AiError('upstream', 'synthetic', 502, 'synthetic').klass).toBe('upstream')
  })
})
