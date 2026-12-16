import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Actor } from '@/lib/session.server'

const mocks = vi.hoisted(() => ({
  actorFromToken: vi.fn(),
  dispatch: vi.fn(),
  loadClientRecord: vi.fn(),
  groundClinically: vi.fn(),
}))

vi.mock('@lovable.dev/mcp-js', () => ({ defineTool: (definition: unknown) => definition }))
vi.mock('@/lib/mcp/actor.server', () => ({ actorFromToken: mocks.actorFromToken }))
vi.mock('@/lib/ai/runtime/kernel.server', () => ({ dispatch: mocks.dispatch }))
vi.mock('@/lib/ai/runtime/ego-memory.server', () => ({ loadClientRecord: mocks.loadClientRecord }))
vi.mock('@/lib/ai/runtime/clinical-rag.server', () => ({ groundClinically: mocks.groundClinically }))

import askKernel from '@/lib/mcp/tools/ask-kernel'
import clinicalCheck from '@/lib/mcp/tools/clinical-check'

type ToolResponse = { isError?: boolean; content: { text: string }[] }
function handler<Input>(tool: unknown) {
  return (tool as { handler: (input: Input, context: { isAuthenticated: () => boolean }) => Promise<ToolResponse> }).handler
}
const ask = handler<{ question: string; agent_key: string | null; client_id: string | null }>(askKernel)
const clinical = handler<{ drugs: string[]; patient_id: string | null }>(clinicalCheck)
const ctx = { isAuthenticated: () => true }
const actor: Actor = {
  userId: 'synthetic-user',
  organizationId: 'synthetic-org',
  branchId: null,
  roles: [],
  orgRole: 'pharmacist',
  correlationId: 'synthetic-run',
  ip: null,
  userAgent: null,
}

describe('MCP AI security boundaries', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.actorFromToken.mockResolvedValue(actor)
    mocks.dispatch.mockResolvedValue({ output: 'Synthetic result' })
    mocks.groundClinically.mockResolvedValue({
      ran: false, providerId: null, confidence: 'unverified', highestSeverity: null, warnings: [],
    })
  })

  it('denies a viewer before invoking the kernel', async () => {
    mocks.actorFromToken.mockResolvedValue({ ...actor, orgRole: 'viewer' })
    const result = await ask({ question: 'test', agent_key: null, client_id: null }, ctx)
    expect(result.isError).toBe(true)
    expect(mocks.dispatch).not.toHaveBeenCalled()
  })

  it('routes an authorized default request to the registered pharmacy assistant', async () => {
    const result = await ask({ question: 'test', agent_key: null, client_id: null }, ctx)
    expect(result.isError).not.toBe(true)
    expect(mocks.dispatch).toHaveBeenCalledWith(actor, expect.objectContaining({ agentKey: 'pharmacy_assistant' }))
  })

  it('denies unauthorized clinical checks before patient lookup', async () => {
    mocks.actorFromToken.mockResolvedValue({ ...actor, orgRole: 'viewer' })
    const result = await clinical({ drugs: ['synthetic drug'], patient_id: 'synthetic-patient' }, ctx)
    expect(result.isError).toBe(true)
    expect(mocks.loadClientRecord).not.toHaveBeenCalled()
    expect(mocks.groundClinically).not.toHaveBeenCalled()
  })

  it('does not report no warnings when clinical evidence was not retrieved', async () => {
    const result = await clinical({ drugs: ['synthetic drug'], patient_id: null }, ctx)
    expect(result.isError).toBe(true)
    expect(result.content[0]?.text).not.toContain('No warnings returned')
  })
})
