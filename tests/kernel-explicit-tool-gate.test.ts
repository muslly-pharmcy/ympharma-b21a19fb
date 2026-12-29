import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Actor } from '../src/lib/session.server'

const mocks = vi.hoisted(() => ({
  from: vi.fn(), agentSelect: vi.fn(), agentEq: vi.fn(), agentSingle: vi.fn(),
  auditInsert: vi.fn(), auditSelect: vi.fn(), auditSingle: vi.fn(),
  runInsert: vi.fn(), runUpdate: vi.fn(), runSelect: vi.fn(), runSingle: vi.fn(), runEq: vi.fn(),
  loadCaps: vi.fn(), requireCap: vi.fn(), preflight: vi.fn(), budget: vi.fn(), settle: vi.fn(),
  prompt: vi.fn(), agentSkill: vi.fn(), skillDirective: vi.fn(), classify: vi.fn(), routeModel: vi.fn(),
  getTool: vi.fn(), listTools: vi.fn(), searchExecute: vi.fn(), privateExecute: vi.fn(),
  hasPermission: vi.fn(), generateText: vi.fn(), gateway: vi.fn(), model: vi.fn(), evaluation: vi.fn(),
  volition: vi.fn(), renderVolition: vi.fn(), riskFloor: vi.fn(), needsApproval: vi.fn(), approval: vi.fn(),
}))
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: mocks.from } }))
vi.mock('@/lib/backend/admin.server', () => ({ supabaseAdmin: { from: mocks.from } }))
vi.mock('@/lib/session.server', () => ({ hasPermission: mocks.hasPermission }))
vi.mock('ai', () => ({ generateText: mocks.generateText }))
vi.mock('@/lib/ai/gateway.server', () => ({ createLovableAiGatewayProvider: mocks.gateway }))
vi.mock('@/lib/ai/tools.server', () => ({ getTool: mocks.getTool, listTools: mocks.listTools }))
vi.mock('@/lib/ai/runtime/prompt-registry.server', () => ({
  loadApprovedPrompt: mocks.prompt, PromptRegistryError: class PromptRegistryError extends Error {},
}))
vi.mock('@/lib/ai/runtime/capability-registry.server', () => ({
  loadCapabilities: mocks.loadCaps, requireCapability: mocks.requireCap, CapabilityLookupError: class CapabilityLookupError extends Error {},
}))
vi.mock('@/lib/ai/runtime/safety-layer.server', () => ({ preflight: mocks.preflight }))
vi.mock('@/lib/ai/runtime/budget-engine.server', () => ({ checkBudgets: mocks.budget, settleBudgets: mocks.settle }))
vi.mock('@/lib/ai/runtime/evaluation-engine.server', () => ({ recordEvaluation: mocks.evaluation }))
vi.mock('@/lib/ai/runtime/agent-skill-catalog', () => ({ agentSkill: mocks.agentSkill, agentSkillDirective: mocks.skillDirective }))
vi.mock('@/lib/ai/runtime/intent-router', () => ({ classifyIntent: mocks.classify }))
vi.mock('@/lib/ai/runtime/model-router', () => ({ routeModel: mocks.routeModel }))
vi.mock('@/lib/ai/runtime/volition.server', () => ({
  runVolition: mocks.volition, renderVolitionDirective: mocks.renderVolition, minimumClinicalRisk: mocks.riskFloor,
}))
vi.mock('@/lib/ai/runtime/hitl.server', () => ({ requiresApproval: mocks.needsApproval, requestApproval: mocks.approval }))

const actor: Actor = {
  organizationId: '11111111-1111-4111-8111-111111111111',
  userId: '22222222-2222-4222-8222-222222222222',
  branchId: null, orgRole: 'pharmacist', roles: [], correlationId: 'synthetic', ip: null, userAgent: null,
}
const agent = { key: 'synthetic', prompt_key: 'synthetic.prompt', is_active: true, model: null, allowed_tools: ['search_products', 'list_low_stock'], temperature: 0.2, max_tokens: 100 }
const caps = { agent_key: 'synthetic', can_execute: true, can_call_tools: true, can_read: true, can_write: false, can_approve: false, can_learn: false, allowed_domains: ['catalog', 'inventory'] }
const productId = '33333333-3333-4333-8333-333333333333'
const publicResult = {
  ok: true,
  data: {
    source: 'approved_public_catalog', clinicalVerified: false,
    matches: [{ id: productId, name_ar: 'synthetic public product name', name_en: null, guidePath: '/product/' + productId + '#medication-guide' }],
    guidance: 'synthetic untrusted guidance text',
  },
}
const publicQuery = { search_products: { query: 'synthetic', publicOnly: true, limit: 5 } }
const deniedFetch = vi.hoisted(() => {
  const deny = vi.fn(async () => { throw new Error('unexpected external network in synthetic tool test') })
  vi.stubGlobal('fetch', deny)
  return deny
})
let dispatch: typeof import('../src/lib/ai/runtime/kernel.server').dispatch
let getToolMeta: typeof import('../src/lib/ai/runtime/tool-registry.server').getToolMeta
let prepareRequestedKernelTools: typeof import('../src/lib/ai/runtime/tool-registry.server').prepareRequestedKernelTools
let reviewedPublicToolContext: typeof import('../src/lib/ai/runtime/tool-registry.server').reviewedPublicToolContext

beforeEach(async () => {
  vi.resetAllMocks()
  vi.stubGlobal('fetch', deniedFetch)
  vi.stubEnv('LOVABLE_API_KEY', 'synthetic-only')
  mocks.from.mockImplementation((table: string) => {
    if (table === 'air_agents') return { select: mocks.agentSelect }
    if (table === 'air_kernel_calls') return { insert: mocks.auditInsert }
    if (table === 'air_runs') return { insert: mocks.runInsert, update: mocks.runUpdate }
    throw new Error('unexpected database access')
  })
  mocks.agentSelect.mockReturnValue({ eq: mocks.agentEq })
  mocks.agentEq.mockReturnValue({ maybeSingle: mocks.agentSingle })
  mocks.agentSingle.mockResolvedValue({ data: agent, error: null })
  mocks.auditInsert.mockReturnValue({ select: mocks.auditSelect })
  mocks.auditSelect.mockReturnValue({ single: mocks.auditSingle })
  mocks.auditSingle.mockResolvedValue({ data: { id: 'synthetic-audit' }, error: null })
  mocks.runInsert.mockReturnValue({ select: mocks.runSelect })
  mocks.runSelect.mockReturnValue({ single: mocks.runSingle })
  mocks.runSingle.mockResolvedValue({ data: { id: 'synthetic-run' }, error: null })
  mocks.runUpdate.mockReturnValue({ eq: mocks.runEq })
  mocks.runEq.mockReturnValue({ eq: mocks.runEq, select: mocks.runSelect })
  mocks.loadCaps.mockResolvedValue(caps)
  mocks.preflight.mockResolvedValue({ ok: true, redactedInput: 'synthetic', decision: {} })
  mocks.budget.mockResolvedValue({ allowed: true })
  mocks.prompt.mockResolvedValue({ system_prompt: 'synthetic prompt' })
  mocks.agentSkill.mockReturnValue(null)
  mocks.classify.mockReturnValue({ tier: 'fast', clinicalRisk: false, intent: 'catalog', reason: 'synthetic' })
  mocks.routeModel.mockReturnValue({ model: 'synthetic-model', estimatedCostPerMTokenCents: 0 })
  mocks.riskFloor.mockReturnValue('low')
  mocks.needsApproval.mockReturnValue(false)
  mocks.gateway.mockReturnValue(mocks.model)
  mocks.model.mockReturnValue({ modelId: 'synthetic-model' })
  mocks.generateText.mockResolvedValue({ text: 'synthetic answer', usage: { totalTokens: 0 } })
  mocks.hasPermission.mockImplementation((a: Actor, permission: string) =>
    a.orgRole === 'pharmacist' && ['ai.execute', 'catalog.read', 'inventory.read'].includes(permission))
  mocks.getTool.mockImplementation((key: string) => key === 'search_products'
    ? { key, description: 'public synthetic lookup', execute: mocks.searchExecute }
    : { key, description: 'held private lookup', execute: mocks.privateExecute })
  mocks.searchExecute.mockResolvedValue(publicResult)
  mocks.privateExecute.mockResolvedValue({ ok: true, data: { confidential: 'synthetic private stock' } })
  ;({ dispatch } = await import('../src/lib/ai/runtime/kernel.server'))
  ;({ getToolMeta, prepareRequestedKernelTools, reviewedPublicToolContext } = await import('../src/lib/ai/runtime/tool-registry.server'))
})

afterEach(() => {
  try { expect(deniedFetch).not.toHaveBeenCalled() } finally {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})

const request = (toolInputs?: Record<string, Record<string, unknown>>, a = actor) =>
  dispatch(a, { agentKey: 'synthetic', input: 'synthetic', toolInputs, tier: 'fast' })
function expectNoExecutorOrProvider() {
  expect(mocks.searchExecute).not.toHaveBeenCalled()
  expect(mocks.privateExecute).not.toHaveBeenCalled()
  expect(mocks.generateText).not.toHaveBeenCalled()
  expect(mocks.runInsert).not.toHaveBeenCalled()
  expect(mocks.runUpdate).not.toHaveBeenCalled()
  for (const fn of [mocks.gateway, mocks.volition, mocks.evaluation, mocks.budget, mocks.settle, mocks.approval]) expect(fn).not.toHaveBeenCalled()
}

describe('kernel explicit reviewed tool authorization', () => {
  it.each([undefined, {}])('does not auto-run allowlisted tools for absent/empty input', async (inputs) => {
    expect(prepareRequestedKernelTools(actor, caps, agent, inputs, mocks.getTool)).toEqual([])
    await expect(request(inputs)).rejects.toMatchObject({ code: 'provider_admission_required' })
    expectNoExecutorOrProvider()
    expect(mocks.getTool).not.toHaveBeenCalled()
  })

  it.each([
    ['execute false', { can_execute: false }],
    ['read false', { can_read: false }],
    ['tools false', { can_call_tools: false }],
    ['another agent', { agent_key: 'another' }],
  ])('denies capability %s before any executor/provider', async (_name, patch) => {
    mocks.loadCaps.mockResolvedValue({ ...caps, ...patch })
    await expect(request(publicQuery)).rejects.toMatchObject({ code: 'capability_denied' })
    expectNoExecutorOrProvider()
  })

  it.each([{ domains: [] }, { domains: ['inventory'] }, { domains: ['*'] }, { domains: ['Catalog'] }])('requires exact non-empty catalog domain %j', async ({ domains }) => {
    mocks.loadCaps.mockResolvedValue({ ...caps, allowed_domains: domains })
    await expect(request(publicQuery)).rejects.toMatchObject({ code: 'domain_denied' })
    expectNoExecutorOrProvider()
  })

  it.each([
    { organizationId: 'wrong' }, { userId: '' }, { branchId: 'wrong' }, { orgRole: 'not-an-org-role' },
    { roles: ['unknown-app-role'] },
  ])('denies malformed actor %j', async (patch) => {
    await expect(request(publicQuery, { ...actor, ...patch })).rejects.toMatchObject({ code: 'actor_scope_denied' })
    expectNoExecutorOrProvider()
  })

  it('denies missing AI execution permission even with catalog read', async () => {
    mocks.hasPermission.mockImplementation((_a: Actor, permission: string) => permission === 'catalog.read')
    await expect(request(publicQuery)).rejects.toMatchObject({ code: 'permission_denied' })
    expectNoExecutorOrProvider()
  })

  it('requires both AI execution permission and the tool read permission', async () => {
    mocks.hasPermission.mockImplementation((_a: Actor, permission: string) => permission === 'ai.execute')
    await expect(request(publicQuery)).rejects.toMatchObject({ code: 'permission_denied' })
    expect(mocks.hasPermission).toHaveBeenCalledWith(actor, 'ai.execute')
    expect(mocks.hasPermission).toHaveBeenCalledWith(actor, 'catalog.read')
    expectNoExecutorOrProvider()
  })

  it.each([
    { search_products: {} },
    { search_products: { query: '', publicOnly: true } },
    { search_products: { query: 'synthetic', publicOnly: true, limit: true } },
    { search_products: { query: 'synthetic', publicOnly: true, organization_id: 'foreign' } },
  ])('denies invalid input before executing any tool', async (input) => {
    await expect(request(input)).rejects.toMatchObject({ code: 'invalid_tool_input' })
    expectNoExecutorOrProvider()
  })

  it.each([
    { search_products: { query: 'synthetic' } },
    { search_products: { query: 'synthetic', publicOnly: false } },
    { list_low_stock: {} },
  ])('holds private or mixed scope before any executor', async (input) => {
    await expect(request(input)).rejects.toMatchObject({ code: 'tool_scope_held' })
    expectNoExecutorOrProvider()
  })

  it('preflights all requests before executing even the first approved public tool', async () => {
    await expect(request({ ...publicQuery, list_low_stock: {} })).rejects.toMatchObject({ code: 'tool_scope_held' })
    expectNoExecutorOrProvider()
    await expect(request({ ...publicQuery, list_low_stock: { threshold: -1 } })).rejects.toMatchObject({ code: 'invalid_tool_input' })
    expectNoExecutorOrProvider()
  })

  it('denies unallowed and unregistered keys without partially executing the public tool', async () => {
    await expect(request({ ...publicQuery, unallowed: {} })).rejects.toMatchObject({ code: 'tool_not_allowlisted' })
    mocks.agentSingle.mockResolvedValue({ data: { ...agent, allowed_tools: [...agent.allowed_tools, 'unregistered'] }, error: null })
    await expect(request({ ...publicQuery, unregistered: {} })).rejects.toMatchObject({ code: 'tool_metadata_denied' })
    mocks.agentSingle.mockResolvedValue({ data: { ...agent, allowed_tools: [...agent.allowed_tools, 'constructor'] }, error: null })
    await expect(request({ ...publicQuery, constructor: {} })).rejects.toMatchObject({ code: 'tool_metadata_denied' })
    expectNoExecutorOrProvider()
  })

  it('does not accept inherited tool input or mismatched executor identity', async () => {
    await expect(request(Object.create(publicQuery))).rejects.toMatchObject({ code: 'request_shape_denied' })
    mocks.getTool.mockReturnValue({ key: 'different', description: 'wrong', execute: mocks.privateExecute })
    await expect(request(publicQuery)).rejects.toMatchObject({ code: 'tool_metadata_denied' })
    expectNoExecutorOrProvider()
  })

  it('denies a future registered mutation even if caller has can_write', async () => {
    const meta = getToolMeta('search_products')!
    const original = meta.capability
    try {
      meta.capability = 'write'
      mocks.loadCaps.mockResolvedValue({ ...caps, can_write: true })
      await expect(request(publicQuery)).rejects.toMatchObject({ code: 'tool_capability_held' })
      expectNoExecutorOrProvider()
    } finally { meta.capability = original }
  })

  it('prepares only the explicitly requested public lookup and projects only reviewed count, without execution', async () => {
    const plan = prepareRequestedKernelTools(actor, caps, agent, publicQuery, mocks.getTool)
    expect(plan).toHaveLength(1)
    expect(plan[0]).toMatchObject({ tool: { key: 'search_products', execute: mocks.searchExecute }, input: publicQuery.search_products })
    const projection = reviewedPublicToolContext(publicResult, publicQuery.search_products)
    expect(JSON.parse(projection)).toMatchObject({ source: 'approved_public_catalog', clinicalVerified: false, matchCount: 1 })
    for (const secret of [productId, publicResult.data.matches[0]!.name_ar, publicResult.data.guidance]) expect(projection).not.toContain(secret)
    await expect(request(publicQuery)).rejects.toMatchObject({ code: 'provider_admission_required' })
    expectNoExecutorOrProvider()
    expect(mocks.auditInsert).toHaveBeenCalledWith(expect.objectContaining({ policy_key: 'provider_admission_required', allowed: false, decision: {} }))
  })

  it.each([
    { ok: false, error: 'synthetic sensitive upstream message' },
    { ...publicResult, data: { ...publicResult.data, source: 'private_catalog' } },
    { ...publicResult, data: { ...publicResult.data, private: 'synthetic sensitive data' } },
    { ...publicResult, data: { ...publicResult.data, clinicalVerified: true } },
    { ...publicResult, data: { ...publicResult.data, matches: [{ ...publicResult.data.matches[0], guidePath: '/wrong-route' }] } },
    { ...publicResult, data: { ...publicResult.data, matches: [{ ...publicResult.data.matches[0], inventory: 'synthetic sensitive inventory' }] } },
    { ...publicResult, data: { ...publicResult.data, matches: Array.from({ length: 6 }, () => publicResult.data.matches[0]) } },
  ])('rejects unverified result or error via direct strict projection, while kernel remains held', async (result) => {
    // Test the actual result validator directly; invoking a paid dispatch to
    // reach it would bypass the new admission boundary.
    expect(() => reviewedPublicToolContext(result, publicQuery.search_products)).toThrow('AI tool authorization')
    mocks.searchExecute.mockResolvedValue(result)
    await expect(request(publicQuery)).rejects.toMatchObject({ code: 'provider_admission_required' })
    expectNoExecutorOrProvider()
    expect(JSON.stringify(mocks.auditInsert.mock.calls)).not.toContain('synthetic sensitive')
  })

  it('denies an unavailable registry without claiming a successful run or logged incident', async () => {
    mocks.agentSingle.mockResolvedValue({ error: { message: 'fetch failed synthetic private driver error' }, data: null })
    const failure = await request(publicQuery).catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(Error)
    expect((failure as Error).message).toBe('agent registry unavailable or agent not active')
    expect((failure as Error).message).not.toContain('تم تسجيل الحادثة')
    expect((failure as Error).message).not.toContain('synthetic private driver error')
    expect(mocks.auditInsert).not.toHaveBeenCalled()
    expectNoExecutorOrProvider()
  })
})
