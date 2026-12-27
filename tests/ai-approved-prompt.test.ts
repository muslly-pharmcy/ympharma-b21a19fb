import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  from: vi.fn(), promptSelect: vi.fn(), promptEq: vi.fn(), promptSingle: vi.fn(),
  agentSelect: vi.fn(), agentEq: vi.fn(), agentSingle: vi.fn(), update: vi.fn(),
  auditInsert: vi.fn(), auditSelect: vi.fn(), auditSingle: vi.fn(),
  loadCapabilities: vi.fn(), requireCapability: vi.fn(), preflight: vi.fn(), checkBudgets: vi.fn(),
  generateText: vi.fn(), provider: vi.fn(), routeModel: vi.fn(), classifyIntent: vi.fn(),
  getTool: vi.fn(), listTools: vi.fn(), getToolMeta: vi.fn(), toolRun: vi.fn(), validateTool: vi.fn(),
  memoryRead: vi.fn(), memoryWrite: vi.fn(), clientRead: vi.fn(), clientRender: vi.fn(), clientRemember: vi.fn(),
  clinical: vi.fn(), drugMentions: vi.fn(), volition: vi.fn(), directive: vi.fn(), clinicalRisk: vi.fn(),
  approval: vi.fn(), needsApproval: vi.fn(), evaluation: vi.fn(), settle: vi.fn(), skill: vi.fn(),
}))
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: mocks.from } }))
vi.mock('ai', () => ({ generateText: mocks.generateText }))
vi.mock('@/lib/ai/gateway.server', () => ({ createLovableAiGatewayProvider: mocks.provider }))
vi.mock('@/lib/ai/tools.server', () => ({ getTool: mocks.getTool, listTools: mocks.listTools }))
vi.mock('@/lib/ai/runtime/model-router', () => ({ routeModel: mocks.routeModel }))
vi.mock('@/lib/ai/runtime/capability-registry.server', () => ({
  CapabilityLookupError: class CapabilityLookupError extends Error {},
  loadCapabilities: mocks.loadCapabilities, requireCapability: mocks.requireCapability,
}))
vi.mock('@/lib/ai/runtime/safety-layer.server', () => ({ preflight: mocks.preflight }))
vi.mock('@/lib/ai/runtime/budget-engine.server', () => ({ checkBudgets: mocks.checkBudgets, settleBudgets: mocks.settle }))
vi.mock('@/lib/ai/runtime/evaluation-engine.server', () => ({ recordEvaluation: mocks.evaluation }))
vi.mock('@/lib/ai/runtime/tool-registry.server', () => ({
  getToolMeta: mocks.getToolMeta, runToolWithPolicy: mocks.toolRun, validateToolInput: mocks.validateTool,
}))
vi.mock('@/lib/ai/runtime/memory-manager.server', () => ({ buildContextBlock: mocks.memoryRead, remember: mocks.memoryWrite }))
vi.mock('@/lib/ai/runtime/intent-router', () => ({ classifyIntent: mocks.classifyIntent }))
vi.mock('@/lib/ai/runtime/ego-memory.server', () => ({
  loadClientRecord: mocks.clientRead, renderClientRecordBlock: mocks.clientRender, rememberForClient: mocks.clientRemember,
}))
vi.mock('@/lib/ai/runtime/clinical-rag.server', () => ({ extractDrugMentions: mocks.drugMentions, groundClinically: mocks.clinical }))
vi.mock('@/lib/ai/runtime/volition.server', () => ({
  minimumClinicalRisk: mocks.clinicalRisk, runVolition: mocks.volition, renderVolitionDirective: mocks.directive,
}))
vi.mock('@/lib/ai/runtime/hitl.server', () => ({ requestApproval: mocks.approval, requiresApproval: mocks.needsApproval }))
vi.mock('@/lib/ai/runtime/agent-skill-catalog', () => ({ agentSkillDirective: mocks.skill }))

const valid = {
  key: 'synthetic.prompt', version: 2, status: 'approved', system_prompt: 'synthetic prompt body',
  guardrails: { allow: false, domains: ['inventory'], nested: { value: null } },
  output_schema: { type: 'object', properties: { answer: { type: 'string' } }, required: ['answer'] },
  rollback_version: 1, approved_by: '11111111-1111-4111-8111-111111111111',
  approved_at: '2026-01-01T00:00:00.123456+00:00', evaluation_score: 0.8,
}
const actor = {
  organizationId: '11111111-1111-4111-8111-111111111111',
  userId: '22222222-2222-4222-8222-222222222222', branchId: null, roles: [],
  orgRole: 'pharmacist' as const, correlationId: 'synthetic', ip: null, userAgent: null,
}
const downstream = [
  mocks.generateText, mocks.provider, mocks.routeModel, mocks.classifyIntent, mocks.getTool,
  mocks.listTools, mocks.getToolMeta, mocks.toolRun, mocks.validateTool, mocks.memoryRead,
  mocks.memoryWrite, mocks.clientRead, mocks.clientRender, mocks.clientRemember, mocks.clinical,
  mocks.drugMentions, mocks.volition, mocks.directive, mocks.clinicalRisk, mocks.approval,
  mocks.needsApproval, mocks.evaluation, mocks.settle, mocks.skill,
]
const deniedFetch = vi.fn(async () => { throw new Error('unexpected network in synthetic prompt test') })
let loadApprovedPrompt: typeof import('../src/lib/ai/runtime/prompt-registry.server').loadApprovedPrompt
let rollbackPrompt: typeof import('../src/lib/ai/runtime/prompt-registry.server').rollbackPrompt
let dispatch: typeof import('../src/lib/ai/runtime/kernel.server').dispatch

beforeEach(async () => {
  vi.resetAllMocks()
  vi.stubGlobal('fetch', deniedFetch)
  vi.stubEnv('LOVABLE_API_KEY', 'synthetic-only')
  for (const fn of downstream) fn.mockImplementation(() => { throw new Error('unexpected downstream operation') })
  mocks.from.mockImplementation((table: string) => {
    if (table === 'air_prompts') return { select: mocks.promptSelect, update: mocks.update }
    if (table === 'air_agents') return { select: mocks.agentSelect }
    if (table === 'air_kernel_calls') return { insert: mocks.auditInsert }
    throw new Error('unexpected database access')
  })
  mocks.promptSelect.mockReturnValue({ eq: mocks.promptEq })
  mocks.promptEq.mockReturnValue({ maybeSingle: mocks.promptSingle })
  mocks.promptSingle.mockResolvedValue({ data: valid, error: null })
  mocks.update.mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) })
  mocks.agentSelect.mockReturnValue({ eq: mocks.agentEq })
  mocks.agentEq.mockReturnValue({ maybeSingle: mocks.agentSingle })
  mocks.agentSingle.mockResolvedValue({ data: { key: 'synthetic', prompt_key: valid.key, is_active: true }, error: null })
  mocks.auditInsert.mockReturnValue({ select: mocks.auditSelect })
  mocks.auditSelect.mockReturnValue({ single: mocks.auditSingle })
  mocks.auditSingle.mockResolvedValue({ data: { id: 'synthetic-audit-id' }, error: null })
  mocks.loadCapabilities.mockResolvedValue({ can_execute: true, can_call_tools: true, can_learn: true })
  mocks.preflight.mockResolvedValue({ ok: true, redactedInput: 'synthetic', decision: {} })
  mocks.checkBudgets.mockResolvedValue({ allowed: true })
  ;({ loadApprovedPrompt, rollbackPrompt } = await import('../src/lib/ai/runtime/prompt-registry.server'))
  ;({ dispatch } = await import('../src/lib/ai/runtime/kernel.server'))
})

afterEach(() => {
  try { expect(deniedFetch).not.toHaveBeenCalled() } finally {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  }
})

describe('approved prompt registry exact-version boundary', () => {
  it('accepts the reviewed exact version with valid guardrails and optional schema', async () => {
    await expect(loadApprovedPrompt(valid.key)).resolves.toEqual(valid)
    expect(mocks.promptEq).toHaveBeenCalledWith('key', valid.key)
    mocks.promptSingle.mockResolvedValue({ data: { ...valid, output_schema: null, rollback_version: null, evaluation_score: null }, error: null })
    await expect(loadApprovedPrompt(valid.key)).resolves.toMatchObject({ output_schema: null, rollback_version: null })
  })

  it.each([
    ['draft', { status: 'draft' }],
    ['deprecated', { status: 'deprecated' }],
    ['unknown status', { status: null }],
    ['wrong key', { key: 'unrelated' }],
    ['zero version', { version: 0 }],
    ['negative version', { version: -1 }],
    ['decimal version', { version: 1.5 }],
    ['unsafe version', { version: Number.MAX_SAFE_INTEGER + 1 }],
    ['blank system prompt', { system_prompt: ' \n ' }],
    ['format-only body', { system_prompt: '\u200b\u200f' }],
    ['guardrails array', { guardrails: [] }],
    ['guardrails string', { guardrails: 'text' }],
    ['guardrails null', { guardrails: null }],
    ['guardrails non-JSON nested', { guardrails: { value: undefined } }],
    ['guardrails non-finite number', { guardrails: { value: Infinity } }],
    ['schema array', { output_schema: [] }],
    ['schema string', { output_schema: 'invalid' }],
    ['schema malformed type', { output_schema: { type: 'invalid' } }],
    ['schema malformed properties', { output_schema: { properties: 'invalid' } }],
    ['schema malformed nested', { output_schema: { properties: { a: { required: ['x', 'x'] } } } }],
    ['invalid rollback version', { rollback_version: 2 }],
    ['invalid evaluation score', { evaluation_score: NaN }],
  ])('denies structurally invalid row: %s', async (_name, patch) => {
    mocks.promptSingle.mockResolvedValue({ data: { ...valid, ...patch }, error: null })
    await expect(loadApprovedPrompt(valid.key)).rejects.toMatchObject({ code: 'invalid_prompt' })
  })

  it.each([
    ['missing reviewer', { approved_by: null }],
    ['blank reviewer', { approved_by: ' ' }],
    ['not a UUID', { approved_by: 'synthetic reviewer' }],
    ['nil UUID', { approved_by: '00000000-0000-0000-0000-000000000000' }],
    ['missing approval timestamp', { approved_at: null }],
    ['non-date approval timestamp', { approved_at: 'not a date' }],
    ['invalid calendar day', { approved_at: '2026-02-31T00:00:00Z' }],
    ['missing timezone', { approved_at: '2026-01-01T00:00:00' }],
    ['future approval timestamp', { approved_at: '2999-01-01T00:00:00Z' }],
  ])('denies insufficient review metadata: %s', async (_name, patch) => {
    mocks.promptSingle.mockResolvedValue({ data: { ...valid, ...patch }, error: null })
    await expect(loadApprovedPrompt(valid.key)).rejects.toMatchObject({ code: 'review_required' })
  })

  it('detects a cyclic guardrail object without accepting or hanging', async () => {
    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    mocks.promptSingle.mockResolvedValue({ data: { ...valid, guardrails: cyclic }, error: null })
    await expect(loadApprovedPrompt(valid.key)).rejects.toMatchObject({ code: 'invalid_prompt' })
  })

  it('rejects missing rows and lookup failures without exposing provider details', async () => {
    mocks.promptSingle.mockResolvedValueOnce({ data: null, error: null })
    await expect(loadApprovedPrompt(valid.key)).rejects.toMatchObject({ code: 'not_found' })
    mocks.promptSingle.mockResolvedValueOnce({ data: valid, error: { message: 'synthetic upstream secret' } })
    await expect(loadApprovedPrompt(valid.key)).rejects.toMatchObject({ code: 'lookup_failed', message: 'prompt-registry: lookup unavailable' })
    mocks.promptSingle.mockRejectedValueOnce(new Error('synthetic upstream secret'))
    await expect(loadApprovedPrompt(valid.key)).rejects.toMatchObject({ code: 'lookup_failed', message: 'prompt-registry: lookup unavailable' })
    mocks.from.mockImplementationOnce(() => { throw new Error('synthetic upstream secret') })
    await expect(loadApprovedPrompt(valid.key)).rejects.toMatchObject({ code: 'lookup_failed' })
  })

  it('denies blank keys before any database lookup', async () => {
    await expect(loadApprovedPrompt('   ')).rejects.toMatchObject({ code: 'invalid_prompt' })
    expect(mocks.from).not.toHaveBeenCalled()
  })

  it('rejects rollback without immutable historical content and performs no read or write', async () => {
    await expect(rollbackPrompt(valid.key)).rejects.toMatchObject({ code: 'rollback_requires_history' })
    expect(mocks.from).not.toHaveBeenCalled()
    expect(mocks.update).not.toHaveBeenCalled()
  })
})

describe('kernel prompt-denial boundary', () => {
  it.each([
    ['draft', { data: { ...valid, status: 'draft' }, error: null }, 'invalid_prompt'],
    ['unreviewed', { data: { ...valid, approved_at: null }, error: null }, 'review_required'],
    ['wrong key', { data: { ...valid, key: 'other' }, error: null }, 'invalid_prompt'],
    ['malformed guardrails', { data: { ...valid, guardrails: [] }, error: null }, 'invalid_prompt'],
    ['missing', { data: null, error: null }, 'not_found'],
    ['lookup fault', { data: valid, error: { message: 'synthetic secret' } }, 'lookup_failed'],
  ])('rejects %s before model, tool, patient, memory or run creation', async (_name, row, code) => {
    mocks.promptSingle.mockResolvedValue(row)
    // The separate memory/clinical tests cover early client-ID holds. Here omit clientId to reach the prompt gate.
    await expect(dispatch(actor, { agentKey: 'synthetic', input: 'synthetic', tier: 'deep', toolInputs: { synthetic: {} } }))
      .rejects.toMatchObject({ code })
    for (const fn of downstream) expect(fn).not.toHaveBeenCalled()
    expect(mocks.from.mock.calls.map(([table]) => table)).toEqual(['air_agents', 'air_prompts', 'air_kernel_calls'])
    expect(mocks.auditInsert).toHaveBeenCalledWith(expect.objectContaining({ allowed: false, policy_key: 'prompt_registry_required', denied_reason: code }))
    expect(JSON.stringify(mocks.auditInsert.mock.calls)).not.toContain('synthetic prompt body')
    expect(JSON.stringify(mocks.auditInsert.mock.calls)).not.toContain('synthetic secret')
  })

  it('preserves the original denied prompt error even if denial audit fails', async () => {
    mocks.promptSingle.mockResolvedValue({ data: { ...valid, status: 'draft' }, error: null })
    mocks.auditSingle.mockRejectedValue(new Error('synthetic audit failure'))
    await expect(dispatch(actor, { agentKey: 'synthetic', input: 'synthetic' })).rejects.toMatchObject({ code: 'invalid_prompt' })
    expect(mocks.generateText).not.toHaveBeenCalled()
    expect(mocks.memoryRead).not.toHaveBeenCalled()
  })
})
