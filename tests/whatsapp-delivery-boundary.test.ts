import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { notifyOrderPlaced, sendWhatsAppText, whatsappTransportStatus } from '../src/lib/whatsapp/send.server'
import { resolveWhatsAppTestRecipient } from '../src/lib/whatsapp/test-recipient'

const db = vi.hoisted(() => ({ from: vi.fn() }))
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: db }))
const phone = '+967700000001'
const payload = { orderId: 'synthetic-order', total: 10, address: 'synthetic-address', status: 'pending', customerName: 'synthetic-name' }
function setup() {
  vi.stubEnv('WHATSAPP_ACCESS_TOKEN', 'synthetic-token')
  vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', '1234567890123')
  db.from.mockReset().mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { value: true }, error: null }) }) }) })
  const fetcher = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({ messages: [{ id: 'wamid.synthetic' }] }), { status: 200 }))
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.clearAllMocks() })
describe('WhatsApp delivery boundary', () => {
  it('holds checkout automatic notification before reading global settings or sending private order data', async () => {
    const fetcher = setup()
    const result = await notifyOrderPlaced(phone, payload)
    expect(result.ok).toBe(false)
    expect(result.code).toBe('held_recipient_unverified')
    expect(db.from).not.toHaveBeenCalled()
    expect(fetcher).not.toHaveBeenCalled()
  })
  it.each(['', '../synthetic', '123?token=leak', ' 123 '])('rejects missing or malformed sender id %s before transport', async sender => {
    const fetcher = setup()
    vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', sender)
    expect((await sendWhatsAppText(phone, 'synthetic')).ok).toBe(false)
    expect(fetcher).not.toHaveBeenCalled()
  })
  it('requires redirects to fail instead of forwarding synthetic message', async () => {
    const fetcher = setup()
    const result = await sendWhatsAppText(phone, 'synthetic')
    expect(result.ok).toBe(true)
    expect(result.outcome).toBe('accepted_by_provider')
    expect(fetcher.mock.calls[0]?.[1]?.redirect).toBe('error')
  })
  it('does not echo upstream private details or attacker supplied error codes', async () => {
    const fetcher = setup()
    fetcher.mockResolvedValue(new Response(JSON.stringify({error:{message:'synthetic-private-secret',code:'synthetic-private-code'}}), { status: 400 }))
    const result = await sendWhatsAppText(phone, 'synthetic')
    expect(result.ok).toBe(false)
    expect(JSON.stringify(result)).not.toContain('synthetic-private')
    expect(result.code).toBe('400')
  })
  it.each([408, 502])('ambiguous status %s is not retried or treated as rejected', async status => {
    const fetcher = setup()
    fetcher.mockResolvedValue(new Response('{}', { status }))
    expect((await sendWhatsAppText(phone, 'synthetic')).outcome).toBe('unknown')
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
  it.each(['synthetic-private-address', 'wamid.bad\nprivate', 'wamid.'])('rejects malformed provider receipt instead of publishing it', async id => {
    const fetcher = setup()
    fetcher.mockResolvedValue(new Response(JSON.stringify({messages:[{id}]}), {status:200}))
    const result = await sendWhatsAppText(phone, 'synthetic')
    expect(result.outcome).toBe('unknown')
    expect(result.messageId).toBeUndefined()
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
  it('a contradictory success/error receipt is unknown', async () => {
    const fetcher = setup()
    fetcher.mockResolvedValue(new Response(JSON.stringify({messages:[{id:'wamid.synthetic'}],error:{code:1}}), {status:200}))
    expect((await sendWhatsAppText(phone,'synthetic')).outcome).toBe('unknown')
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
  it('reports unverified config and held automatic status without claiming delivery', () => {
    setup()
    vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID','')
    expect(whatsappTransportStatus()).toMatchObject({configured:false,phoneNumberId:'',automatic:'held_recipient_unverified',inbound:'held_unscoped'})
    vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID','1234567890123')
    expect(whatsappTransportStatus()).toMatchObject({configured:true,automatic:'held_recipient_unverified',inbound:'held_unscoped'})
  })
  it('a malformed success without a message id is unknown and not retried', async () => {
    const fetcher = setup()
    fetcher.mockResolvedValue(new Response('{"messages":[]}', { status: 200 }))
    expect((await sendWhatsAppText(phone, 'synthetic')).outcome).toBe('unknown')
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
  it('sends exactly the approved international recipient, without prepending Yemen country code twice', async () => {
    const fetcher = setup()
    const recipient = resolveWhatsAppTestRecipient(phone, phone)
    expect(recipient).toBe(phone)
    await sendWhatsAppText(recipient!, 'synthetic')
    const body = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))
    expect(body.to).toBe(phone.slice(1))
  })
  it('rejects letters and non-matching recipient instead of stripping arbitrary characters', () => {
    expect(resolveWhatsAppTestRecipient('junk967700000001', phone)).toBeNull()
    expect(resolveWhatsAppTestRecipient('+967700000002', phone)).toBeNull()
  })
  it('preserves rejection of ambiguous local numbers and accepts exact international formatting', () => {
    expect(resolveWhatsAppTestRecipient('700 000 001', phone)).toBeNull()
    expect(resolveWhatsAppTestRecipient('+967 700 000 001', phone)).toBe(phone)
  })
})

describe('WhatsApp redirect through real isolated HTTP transport', () => {
  const actualFetch = globalThis.fetch
  const servers: Server[] = []
  async function listen(server: Server) {
    servers.push(server)
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
    return 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  }
  afterEach(async () => {
    await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => {
      server.close(() => resolve()); server.closeAllConnections()
    })))
  })
  it.each([301, 302, 303, 307, 308])('does not reach a second origin through HTTP %s', async status => {
    setup()
    let first = 0
    let second = 0
    const sink = await listen(createServer((req, res) => { second++; req.resume(); res.end('{}') }))
    const origin = await listen(createServer((req, res) => {
      first++
      expect(req.headers.authorization).toBe('Bearer synthetic-token')
      req.resume(); res.writeHead(status, {Location: sink + '/second'}); res.end()
    }))
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input))
      expect(url.origin).toBe('https://graph.facebook.com')
      return actualFetch(origin + url.pathname, init)
    })
    const result = await sendWhatsAppText(phone, 'synthetic')
    expect(first).toBe(1)
    expect(second).toBe(0)
    expect(result.outcome).toBe('unknown')
  })
})
