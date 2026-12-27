// Capability Registry — declares what each agent may do.
// Staged strict policy: registration is not a grant. Missing explicit scope is denied.
import type { CapabilityRow } from './types'
import { z } from 'zod'

async function admin() {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
  // Typed client — proxy preserves SupabaseClient<Database> typing.
  return supabaseAdmin
}

// Do not deploy until legitimate scoped grants have been reviewed and tested.
const denied = (): Omit<CapabilityRow, 'agent_key'> => ({
  can_read: false,
  can_write: false,
  can_execute: false,
  can_call_tools: false,
  can_approve: false,
  can_learn: false,
  allowed_domains: [],
})
const validOrg = (id: unknown): id is string => typeof id === 'string' &&
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) && id !== '00000000-0000-0000-0000-000000000000'
const validAgent = (key: unknown): key is string => typeof key === 'string' && /^[a-z0-9_-]{1,128}$/i.test(key)
const capabilityRowSchema = z.object({
  organization_id: z.string().refine(validOrg),
  agent_key: z.string().trim().min(1).max(128),
  can_read: z.boolean(),
  can_write: z.boolean(),
  can_execute: z.boolean(),
  can_call_tools: z.boolean(),
  can_approve: z.boolean(),
  can_learn: z.boolean(),
  allowed_domains: z.array(z.string().trim().min(1).max(255)).max(100).refine((domains) => new Set(domains).size === domains.length),
}).strict()

/**
 * A missing or failed per-organization capability lookup never widens
 * authority. An explicit record is checked against both requested keys.
 */
export class CapabilityLookupError extends Error {
  constructor() {
    super('Unable to load AI capability policy')
    this.name = 'CapabilityLookupError'
  }
}

export function resolveCapabilityLookup(
  orgId: string,
  agentKey: string,
  result: { data: unknown; error: unknown },
): CapabilityRow {
  if (!validOrg(orgId) || !validAgent(agentKey) || !result || result.error !== null)
    throw new CapabilityLookupError()
  if (result.data === null) return { agent_key: agentKey, ...denied() }
  try {
    if (!result.data || typeof result.data !== 'object' || Array.isArray(result.data) ||
        ![Object.prototype, null].includes(Object.getPrototypeOf(result.data))) throw new CapabilityLookupError()
    const own = Object.getOwnPropertyDescriptors(result.data)
    if (Reflect.ownKeys(result.data).length !== Object.keys(capabilityRowSchema.shape).length ||
        Object.values(own).some((d) => !d.enumerable || !Object.prototype.hasOwnProperty.call(d, 'value')))
      throw new CapabilityLookupError()
    const parsed = capabilityRowSchema.safeParse(result.data)
    if (!parsed.success || parsed.data.agent_key !== agentKey || parsed.data.organization_id !== orgId)
      throw new CapabilityLookupError()
    const { organization_id: _scope, ...caps } = parsed.data
    return caps
  } catch { throw new CapabilityLookupError() }
}

export async function loadCapabilities(orgId: string, agentKey: string): Promise<CapabilityRow> {
  if (!validOrg(orgId) || !validAgent(agentKey)) throw new CapabilityLookupError()
  try {
    const sb = await admin()
    const { data, error } = await sb.from('air_capabilities')
      .select('organization_id, agent_key, can_read, can_write, can_execute, can_call_tools, can_approve, can_learn, allowed_domains')
      .eq('organization_id', orgId).eq('agent_key', agentKey).maybeSingle()
    return resolveCapabilityLookup(orgId, agentKey, { data, error })
  } catch { throw new CapabilityLookupError() }
}

export function requireCapability(caps: CapabilityRow, cap: keyof Omit<CapabilityRow, 'agent_key' | 'allowed_domains'>): void {
  if (!Object.prototype.hasOwnProperty.call(caps, cap) || caps[cap] !== true) throw new Error(`capability denied: ${caps.agent_key} lacks ${cap}`)
}
