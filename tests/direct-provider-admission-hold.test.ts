import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const mocks = vi.hoisted(() => ({
  from: vi.fn(), fetchInventoryContext: vi.fn(), gateway: vi.fn(), generateText: vi.fn(),
  recordAiCall: vi.fn(), routeModel: vi.fn(),
}))
vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    type Args = { data: unknown; context: unknown }
    let validate = (raw: unknown): unknown => raw
    const builder = {
      middleware: () => builder,
      validator: (fn: typeof validate) => { validate = fn; return builder },
      handler: (fn: (args: Args) => Promise<unknown>, original?: (args: Args) => Promise<unknown>) => {
        const execute = (args: Args) => (original ?? fn)({ ...args, data: validate(args.data) })
        return Object.assign(execute, { __executeServer: execute })
      },
    }
    return builder
  },
}))
vi.mock('@tanstack/react-start/server-rpc', () => ({ createServerRpc: (_meta: unknown, fn: unknown) => fn }))
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }))
vi.mock('@/lib/ai/runtime/data-bridge.server', () => ({
  fetchInventoryContext: mocks.fetchInventoryContext,
}))
vi.mock('@/lib/ai/gateway.server', () => ({ createLovableAiGatewayProvider: mocks.gateway }))
vi.mock('ai', () => ({ generateText: mocks.generateText }))
vi.mock('@/lib/ai/observability.server', () => ({ recordAiCall: mocks.recordAiCall }))
vi.mock('@/lib/ai/runtime/model-router', () => ({ routeModel: mocks.routeModel }))

const deniedFetch = vi.fn(async () => { throw new Error('unexpected network') })
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('fetch', deniedFetch)
  vi.stubEnv('LOVABLE_API_KEY', 'synthetic-never-use')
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

describe('direct external generation cannot bypass held dispatcher', () => {
  it.each(['synthetic-never-use', ''])('social generation returns an explicit failure (%s)', async (key) => {
    vi.stubEnv('LOVABLE_API_KEY', key)
    const { generateSocialPosts_createServerFn_handler: generateSocialPosts } = await import('../src/lib/social.functions?tss-serverfn-split')
    const result = await generateSocialPosts({ context: { supabase: { from: mocks.from } }, data: {
      platforms: ['facebook', 'instagram'], tone: 'friendly', topic: 'synthetic confidential text',
    }})
    expect(result).toEqual(expect.objectContaining({ok: false, posts: [], error: expect.stringContaining('حجز الميزانية')}))
    expect(result.error).not.toContain('synthetic')
  })
  it.each(['synthetic-never-use', ''])('cosmic search denies before catalog or query egress (%s)', async (key) => {
    vi.stubEnv('LOVABLE_API_KEY', key)
    const { cosmicSearch_createServerFn_handler: cosmicSearch } = await import('../src/lib/cosmic-search.functions?tss-serverfn-split')
    await expect(cosmicSearch({ context: { supabase: { from: mocks.from } }, data: {query: 'synthetic private search'} }))
      .rejects.toMatchObject({ code: 'provider_admission_required' })
  })
  it.each([true, false])('volition denies before provider or reasoning trace, clinical=%s', async (clinicalRisk) => {
    const { runVolition } = await import('../src/lib/ai/runtime/volition.server')
    const args = {
      apiKey: 'synthetic-never-use', input: 'synthetic confidential request',
      clinicalRisk, contextBlock: 'synthetic private context',
      grounding: { block: 'synthetic private evidence' },
    } as Parameters<typeof runVolition>[0]
    await expect(runVolition(args)).rejects.toMatchObject({ code: 'provider_admission_required' })
  })
  it('keeps deterministic risk floor helper without generating', async () => {
    const { resolveVolitionRisk, fallbackTrace } = await import('../src/lib/ai/runtime/volition.server')
    expect(resolveVolitionRisk('low', 'critical', true)).toBe('critical')
    expect(fallbackTrace(true)).toMatchObject({ advisoryOnly: true, requiresHumanVerification: true, model: 'fallback' })
  })
  it('renders honest held status with no social submission or share control', async () => {
    const { SocialAssistantPage } = await import('../src/modules/marketing/SocialAssistantPage')
    const html = renderToStaticMarkup(createElement(SocialAssistantPage))
    expect(html).toContain('التوليد الخارجي متوقف مؤقتًا')
    expect(html).toContain('حجز الميزانية')
    expect(html).toContain('10,000')
    expect(html).toContain('مسودات للمراجعة')
    expect(html).toContain('<select')
    const textareas = html.match(/<textarea[^>]*>/g) ?? []
    expect(textareas).toHaveLength(12)
    expect(textareas.every((field) => /readOnly=""/.test(field))).toBe(true)
    expect(html).not.toMatch(/<input|href="https?:\/\//)
    const { marketingPriorities } = await import('../src/modules/marketing/marketing-ideas')
    const buttons = [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((match) => match[1])
    expect(buttons).toEqual([...marketingPriorities.map((priority) => priority.label), 'إعادة ضبط الفلاتر', 'الأولى', 'السابقة', 'التالية', 'الأخيرة'])
    expect(html).not.toMatch(/<form|<a\s/)
  })
})
