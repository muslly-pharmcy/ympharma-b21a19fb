import { describe, expect, it } from 'vitest'
import {
  CapabilityLookupError,
  resolveCapabilityLookup,
} from '../src/lib/ai/runtime/capability-registry.server'

describe('AI capability registry boundary', () => {
  const agentKey = 'clinical-assistant'

  it('denies all capabilities when no explicit organization row exists', () => {
    expect(resolveCapabilityLookup(agentKey, { data: null, error: null })).toMatchObject({
      agent_key: agentKey,
      can_execute: false,
      can_call_tools: false,
      can_read: false,
      can_learn: false,
      can_approve: false,
      can_write: false,
    })
  })

  it('fails closed when the database query fails', () => {
    expect(() => resolveCapabilityLookup(agentKey, { data: null, error: { message: 'timeout' } }))
      .toThrow(CapabilityLookupError)
  })

  it('fails closed when a capability record is malformed or belongs to another agent', () => {
    expect(() => resolveCapabilityLookup(agentKey, {
      data: { agent_key: 'other-agent', can_read: true },
      error: null,
    })).toThrow(CapabilityLookupError)
  })
})
