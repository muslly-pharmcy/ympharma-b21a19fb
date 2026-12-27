import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendWhatsAppText } from '../src/lib/whatsapp/send.server'

const send = () => sendWhatsAppText('+967777000000', 'رسالة اصطناعية للاختبار')
const mockFetch = () => {
  const fn = vi.fn()
  vi.stubGlobal('fetch', fn)
  return fn
}

describe('WhatsApp provider acceptance and unknown outcomes', () => {
  beforeEach(() => {
    vi.stubEnv('WHATSAPP_ACCESS_TOKEN', 'local-fixture-only')
    vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', '12345000')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('does not report success for a successful HTTP status without a message id', async () => {
    const fetch = mockFetch().mockResolvedValue(new Response('{}'))
    await expect(send()).resolves.toMatchObject({ ok: false, code: 'outcome_unknown', outcome: 'unknown' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
  it('does not resend a request after a network error', async () => {
    const fetch = mockFetch().mockRejectedValue(new TypeError('simulated'))
    await expect(send()).resolves.toMatchObject({ ok: false, outcome: 'unknown' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
  it('does not resend a request after a server error', async () => {
    const fetch = mockFetch().mockResolvedValue(new Response('{}', { status: 503 }))
    await expect(send()).resolves.toMatchObject({ ok: false, outcome: 'unknown' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
  it('separates known rejection from provider acknowledgement', async () => {
    const fetch = mockFetch().mockResolvedValueOnce(new Response('{}', { status: 429 }))
      .mockResolvedValueOnce(new Response('{"messages":[{"id":"wamid.synthetic-test-message"}]}'))
    await expect(send()).resolves.toMatchObject({ ok: false, outcome: 'rejected' })
    await expect(send()).resolves.toMatchObject({ ok: true, messageId: 'wamid.synthetic-test-message', outcome: 'accepted_by_provider' })
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})

