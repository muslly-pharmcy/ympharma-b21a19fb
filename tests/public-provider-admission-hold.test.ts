import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const mocks = vi.hoisted(() => ({
  provider: vi.fn(), patientTool: vi.fn(), telemetry: vi.fn(), recordAiCall: vi.fn(),
  adminFrom: vi.fn(), authGetUser: vi.fn(), session: vi.fn(), logWidgetEvent: vi.fn(),
}))
vi.mock('@/lib/ai/provider.server', () => ({ callOpenAi: mocks.provider }))
vi.mock('@/lib/ai/tools/patient-tools.server', () => ({ executePatientTool: mocks.patientTool, PATIENT_TOOLS: [] }))
vi.mock('@/lib/ai/runtime/telemetry.server', () => ({ recordModuleRun: mocks.telemetry }))
vi.mock('@/lib/ai/observability.server', () => ({ recordAiCall: mocks.recordAiCall }))
vi.mock('@/lib/backend/admin.server', () => ({
  supabaseAdmin: { from: mocks.adminFrom, auth: { getUser: mocks.authGetUser } },
}))
vi.mock('@/integrations/supabase/client.server', () => ({
  supabaseAdmin: { from: mocks.adminFrom, auth: { getUser: mocks.authGetUser } },
}))
vi.mock('@/lib/backend/client', () => ({ supabase: { auth: { getSession: mocks.session } } }))
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getSession: mocks.session } } }))
vi.mock('@/lib/store-requests.functions', () => ({ logWidgetEvent: mocks.logWidgetEvent }))
vi.mock('@/shared/branding', () => ({
  PHARMACY: { nameAr: 'صيدلية المصلي', phone: '+967 782 878 280', whatsappUrl: 'https://wa.me/967782878280' },
}))

const deniedFetch = vi.fn(async () => { throw new Error('unexpected external network') })
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('fetch', deniedFetch)
  vi.stubEnv('LOVABLE_API_KEY', 'synthetic-never-use')
  vi.stubEnv('OPENAI_API_KEY', 'synthetic-never-use')
  vi.stubEnv('CRON_SECRET', 'synthetic-cron-A')
})
afterEach(() => {
  try {
    expect(deniedFetch).not.toHaveBeenCalled()
    for (const spy of Object.values(mocks)) expect(spy).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})

type RouteHandler = (args: { request: Request }) => Promise<Response>
type HandlerRoute = { options: { server: { handlers: { POST: RouteHandler } } } }
async function invokeChat(request: Request): Promise<Response> {
  const { Route } = await import('../src/routes/api/chat-widget')
  return (Route as unknown as HandlerRoute).options.server.handlers.POST({ request })
}
async function invokeCron(request: Request): Promise<Response> {
  const { Route } = await import('../src/routes/api/public/hooks/generate-social-posts')
  return (Route as unknown as HandlerRoute).options.server.handlers.POST({ request })
}
function chat(body: string, authorization?: string) {
  return new Request('http://localhost/api/chat-widget', {
    method: 'POST', body,
    headers: { 'content-type': 'application/json', ...(authorization ? { authorization } : {}) },
  })
}
function cron(secret?: string) {
  return new Request('http://localhost/api/public/hooks/generate-social-posts', {
    method: 'POST', body: 'synthetic unused body',
    headers: secret === undefined ? {} : { 'x-cron-secret': secret },
  })
}

describe('public provider admission hold', () => {
  it.each([undefined, 'Bearer synthetic.test.token', 'Bearer wrong'])(
    'holds chat before request body or auth service (%s)', async (authorization) => {
      const request = chat(JSON.stringify({ messages: [{ role: 'user', content: 'synthetic private health details' }] }), authorization)
      const response = await invokeChat(request)
      expect(response.status).toBe(503)
      expect(response.headers.get('cache-control')).toBe('no-store')
      expect(request.bodyUsed).toBe(false)
      const payload = await response.json()
      expect(payload).toMatchObject({ error: 'provider_admission_required', reply: expect.stringContaining('متوقف مؤقتًا'), correlationId: expect.any(String) })
      expect(JSON.stringify(payload)).not.toContain('synthetic')
    },
  )
  it.each(['invalid json', '{"messages":[]}', 'x'.repeat(65536)])('held path never reads or validates unneeded body', async (body) => {
    const request = chat(body)
    expect((await invokeChat(request)).status).toBe(503)
    expect(request.bodyUsed).toBe(false)
  })
  it('does not accept cron when no shared secret is configured', async () => {
    vi.stubEnv('CRON_SECRET', '')
    const request = cron('synthetic-cron-A')
    expect((await invokeCron(request)).status).toBe(500)
    expect(request.bodyUsed).toBe(false)
  })
  it.each([undefined, 'wrong-length', 'synthetic-cron-B'])('rejects bad cron secret (%s)', async (secret) => {
    const request = cron(secret)
    expect((await invokeCron(request)).status).toBe(401)
    expect(request.bodyUsed).toBe(false)
  })
  it('holds correctly authenticated cron without posting, queueing or reading body', async () => {
    const request = cron('synthetic-cron-A')
    const response = await invokeCron(request)
    expect(response.status).toBe(503)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.json()).toEqual({ ok: false, inserted: 0, error: 'provider_admission_required' })
    expect(request.bodyUsed).toBe(false)
  })
  it.each(['health', 'general'] as const)('shows honest held UI, no input, microphone or prefilled link (%s)', async (kind) => {
    const component = kind === 'health'
      ? (await import('../src/components/store/AiHealthBot')).AiHealthBot
      : (await import('../src/shared/components/ChatWidget')).ChatWidget
    const close = vi.fn()
    const html = renderToStaticMarkup(createElement(component, { onClose: close }))
    expect(html).toContain('متوقف مؤقتًا')
    expect(html).toContain('هذه ليست خدمة طوارئ')
    expect(html).toContain('href="https://wa.me/967782878280"')
    expect(html).not.toMatch(/<input|<textarea|<form|\?text=|24\/7|إدخال صوتي/)
    expect([...html.matchAll(/<button[^>]*>/g)]).toHaveLength(1)
    expect(html).toContain('aria-label="إغلاق"')
    expect(close).not.toHaveBeenCalled()
  })
})
