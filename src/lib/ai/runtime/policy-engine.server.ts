// Policy Engine — declarative deny/require rules matched against Kernel calls.
// Loads org-scoped rules from air_policies (higher priority first); the first
// matching rule wins. Successfully loaded empty ruleset retains existing behavior.
// Registry errors or malformed requirements fail closed; no stale policy cache.
import type { KernelCall, KernelDecision, PolicyRow } from './types'
import type { Actor } from '../../session.server'

async function admin() {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
  // Typed client — proxy preserves SupabaseClient<Database> typing.
  return supabaseAdmin
}

function isPolicyRow(value: unknown): value is PolicyRow {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  if (typeof v.key !== 'string' || typeof v.subject !== 'string' || typeof v.priority !== 'number' ||
      !Number.isFinite(v.priority) || v.is_active !== true || !v.rule ||
      typeof v.rule !== 'object' || Array.isArray(v.rule)) return false
  const r = v.rule as Record<string, unknown>
  if (!Object.keys(r).every(k => ['when','require','deny','reason'].includes(k))) return false
  if (r.deny !== undefined && typeof r.deny !== 'boolean') return false
  if (r.reason !== undefined && typeof r.reason !== 'string') return false
  if (r.when !== undefined) {
    if (!r.when || typeof r.when !== 'object' || Array.isArray(r.when)) return false
    if (!Object.entries(r.when).every(([key,value]) =>
      /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(key) &&
      (value === null || typeof value === 'boolean' || typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))),
    )) return false
  }
  if (r.require !== undefined && (!Array.isArray(r.require) || !r.require.every(
    (x: unknown) => typeof x === 'string' && (x === 'human_approval' || /^role:[a-z_]+$/.test(x)),
  ))) return false
  return true
}

export function decodePolicyRows(result: { data: unknown; error: unknown }, subject: string): PolicyRow[] {
  const {data,error}=result
  if (error || !Array.isArray(data) || !data.every(isPolicyRow) || data.some(row => row.subject !== subject)) {
    throw new Error('Policy registry unavailable or invalid')
  }
  return data as PolicyRow[]
}
async function loadPolicies(orgId: string, subject: string): Promise<PolicyRow[]> {
  const sb = await admin()
  const { data, error } = await sb.from('air_policies')
    .select('key, subject, rule, priority, is_active')
    .eq('organization_id', orgId).eq('subject', subject).eq('is_active', true)
    .order('priority', { ascending: true })
  return decodePolicyRows({data,error}, subject)
}

function matches(when: Record<string, unknown> | undefined, ctx: Record<string, unknown>): boolean {
  if (!when || Object.keys(when).length === 0) return true
  for (const [k, v] of Object.entries(when)) {
    if (ctx[k] !== v) return false
  }
  return true
}

export async function evaluatePolicyWithRegistry(actor: Actor, call: KernelCall, subject: string, read: (org: string, subject: string) => Promise<PolicyRow[]>): Promise<KernelDecision> {
  let rows: PolicyRow[]
  try {
    rows = await read(actor.organizationId, subject)
  } catch {
    return { allowed: false, deniedReason: 'Policy registry unavailable or invalid', policyKey: 'policy_registry_unavailable' }
  }
  for (const row of rows) {
    if (row.rule.when && Object.keys(row.rule.when).some(key => !Object.prototype.hasOwnProperty.call(call.context, key))) {
      return { allowed: false, deniedReason: 'Policy context unavailable', policyKey: row.key }
    }
    if (!matches(row.rule.when, call.context)) continue
    if (row.rule.deny) {
      return { allowed: false, deniedReason: row.rule.reason ?? 'denied by policy', policyKey: row.key }
    }
    const req = row.rule.require ?? []
    for (const need of req) {
      if (need === 'human_approval') {
        return { allowed: false, deniedReason: 'requires human approval', policyKey: row.key, requiresApproval: true }
      }
      if (need.startsWith('role:')) {
        const role = need.slice(5)
        if (!actor.roles.includes(role) && actor.orgRole !== role) {
          return { allowed: false, deniedReason: `requires role ${role}`, policyKey: row.key }
        }
      }
    }
  }
  return { allowed: true }
}

export async function evaluatePolicy(actor: Actor, call: KernelCall, subject: string): Promise<KernelDecision> {
  return evaluatePolicyWithRegistry(actor, call, subject, loadPolicies)
}
