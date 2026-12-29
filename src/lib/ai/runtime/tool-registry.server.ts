// Tool Registry — metadata wrapper over the existing ai/tools.server registry.
// Adds: capability + cost + latency + timeout + retry-policy + owner + version.
// The Kernel consults metadata BEFORE calling ToolExecutor to enforce policy.
import type { ToolDefinition, ToolResult } from '../tools.server'
import { hasPermission, type Actor, type Permission } from '../../session.server'
import type { CapabilityRow } from './types'
import { z } from 'zod'

export interface ToolMetadata {
  key: string
  capability: 'read' | 'write' | 'execute'
  permissions: Permission[]          // exact session permission strings
  domain: 'catalog' | 'inventory' | 'ops' | 'crm' // explicit capability domain
  costCents: number                  // rough per-call cost estimate
  latencyMsP95: number
  timeoutMs: number
  retryPolicy: { attempts: number; backoffMs: number }
  owner: string                      // team/agent owning this tool
  version: number
}

const META: Record<string, ToolMetadata> = {
  search_products:       { key: 'search_products',       capability: 'read',    permissions: ['catalog.read'], domain: 'catalog', costCents: 0, latencyMsP95: 250, timeoutMs: 5000, retryPolicy: { attempts: 2, backoffMs: 300 }, owner: 'catalog',   version: 1 },
  store_query:           { key: 'store_query',           capability: 'read',    permissions: ['catalog.read', 'inventory.read'], domain: 'catalog', costCents: 0, latencyMsP95: 300, timeoutMs: 8000, retryPolicy: { attempts: 2, backoffMs: 300 }, owner: 'catalog',   version: 1 },
  get_product_stock:     { key: 'get_product_stock',     capability: 'read',    permissions: ['inventory.read'], domain: 'inventory', costCents: 0, latencyMsP95: 220, timeoutMs: 5000, retryPolicy: { attempts: 2, backoffMs: 300 }, owner: 'inventory', version: 1 },
  list_low_stock:        { key: 'list_low_stock',        capability: 'read',    permissions: ['inventory.read'], domain: 'inventory', costCents: 0, latencyMsP95: 400, timeoutMs: 8000, retryPolicy: { attempts: 1, backoffMs: 0   }, owner: 'inventory', version: 1 },
  list_expiring_soon:    { key: 'list_expiring_soon',    capability: 'read',    permissions: ['inventory.read'], domain: 'inventory', costCents: 0, latencyMsP95: 300, timeoutMs: 5000, retryPolicy: { attempts: 1, backoffMs: 0   }, owner: 'inventory', version: 1 },
  ops_snapshot:          { key: 'ops_snapshot',          capability: 'read',    permissions: ['purchase.read', 'prescription.read', 'insurance.read'], domain: 'ops', costCents: 0, latencyMsP95: 600, timeoutMs: 8000, retryPolicy: { attempts: 1, backoffMs: 0   }, owner: 'ops',       version: 1 },
  get_loyalty_balance:   { key: 'get_loyalty_balance',   capability: 'read',    permissions: ['ai.loyalty.read', 'loyalty.read', 'customer.read'], domain: 'crm', costCents: 0, latencyMsP95: 200, timeoutMs: 5000, retryPolicy: { attempts: 2, backoffMs: 300 }, owner: 'crm',       version: 1 },
  customer_loyalty_history: { key: 'customer_loyalty_history', capability: 'read', permissions: ['ai.loyalty.read', 'loyalty.read', 'customer.read'], domain: 'crm', costCents: 0, latencyMsP95: 250, timeoutMs: 5000, retryPolicy: { attempts: 2, backoffMs: 300 }, owner: 'crm',   version: 1 },
  suggest_rewards:       { key: 'suggest_rewards',       capability: 'read',    permissions: ['ai.loyalty.read', 'loyalty.read', 'customer.read'], domain: 'crm', costCents: 0, latencyMsP95: 300, timeoutMs: 5000, retryPolicy: { attempts: 1, backoffMs: 0   }, owner: 'crm',       version: 1 },
  campaign_statistics:   { key: 'campaign_statistics',   capability: 'read',    permissions: ['ai.campaign.read', 'campaign.read'], domain: 'crm', costCents: 0, latencyMsP95: 350, timeoutMs: 6000, retryPolicy: { attempts: 1, backoffMs: 0   }, owner: 'crm',       version: 1 },
  segment_preview:       { key: 'segment_preview',       capability: 'read',    permissions: ['ai.campaign.read', 'campaign.read', 'segment.read'], domain: 'crm', costCents: 0, latencyMsP95: 200, timeoutMs: 5000, retryPolicy: { attempts: 1, backoffMs: 0   }, owner: 'crm',       version: 1 },
  recommend_campaign:    { key: 'recommend_campaign',    capability: 'read',    permissions: ['ai.campaign.read', 'campaign.read', 'segment.read'], domain: 'crm', costCents: 0, latencyMsP95: 250, timeoutMs: 5000, retryPolicy: { attempts: 1, backoffMs: 0   }, owner: 'crm',       version: 1 },
  validate_coupon:       { key: 'validate_coupon',       capability: 'read',    permissions: ['campaign.read'], domain: 'crm', costCents: 0, latencyMsP95: 200, timeoutMs: 5000, retryPolicy: { attempts: 1, backoffMs: 0   }, owner: 'crm',       version: 1 },
  promotion_statistics:  { key: 'promotion_statistics',  capability: 'read',    permissions: ['campaign.read'], domain: 'crm', costCents: 0, latencyMsP95: 400, timeoutMs: 6000, retryPolicy: { attempts: 1, backoffMs: 0   }, owner: 'crm',       version: 1 },
  suggest_promotions:    { key: 'suggest_promotions',    capability: 'read',    permissions: ['campaign.read'], domain: 'crm', costCents: 0, latencyMsP95: 250, timeoutMs: 5000, retryPolicy: { attempts: 1, backoffMs: 0   }, owner: 'crm',       version: 1 },
}

// Tool arguments cross the model-to-database boundary.  Keep their contracts
// here, next to the policy metadata, so every caller receives the same
// validation before a tool can query an organization-scoped data source.
const id = z.string().uuid()
const searchText = z.string().trim().min(1).max(120)
const boundedLimit = (fallback: number, maximum: number) =>
  z.coerce.number().int().min(1).max(maximum).optional().default(fallback)

const INPUT_SCHEMAS = {
  search_products: z
    .object({
      query: searchText.optional(),
      publicOnly: z.boolean().optional(),
      code: z.string().trim().min(1).max(80).optional(),
      supplier: z.string().trim().min(1).max(120).optional(),
      limit: boundedLimit(15, 50),
    })
    .strict()
    .refine((value) => value.publicOnly
      ? Boolean(value.query && !value.code && !value.supplier)
      : Boolean(value.query || value.code || value.supplier), {
      message: 'query, code, or supplier is required',
    }),
  store_query: z.object({ productId: id }).strict(),
  get_product_stock: z.object({ product_id: id }).strict(),
  list_low_stock: z.object({ threshold: z.coerce.number().finite().min(0).max(1_000_000).optional().default(10) }).strict(),
  list_expiring_soon: z.object({ days: z.coerce.number().int().min(1).max(365).optional().default(60) }).strict(),
  ops_snapshot: z.object({}).strict(),
  get_loyalty_balance: z.object({ customer_id: id }).strict(),
  customer_loyalty_history: z.object({ customer_id: id, limit: boundedLimit(20, 100) }).strict(),
  suggest_rewards: z.object({ customer_id: id }).strict(),
  campaign_statistics: z.object({ limit: boundedLimit(20, 100) }).strict(),
  segment_preview: z.object({ segment_id: id }).strict(),
  recommend_campaign: z.object({ segment_id: id }).strict(),
  validate_coupon: z.object({ code: z.string().trim().min(1).max(64) }).strict(),
  promotion_statistics: z.object({}).strict(),
  suggest_promotions: z.object({ category: z.string().trim().min(1).max(80).optional(), tier: z.string().trim().min(1).max(80).optional() }).strict(),
} as const

export type ToolInputKey = keyof typeof INPUT_SCHEMAS

export class ToolInputValidationError extends Error {
  constructor(readonly toolKey: string, readonly issues: z.core.$ZodIssue[]) {
    super(`Invalid input for tool '${toolKey}'`)
    this.name = 'ToolInputValidationError'
  }
}

/** A tool cannot cross the kernel boundary without an explicit input contract. */
export class ToolRegistrationError extends Error {
  constructor(readonly toolKey: string, readonly reason: 'missing_input_schema' | 'missing_metadata') {
    super(`Tool '${toolKey}' is not registered for execution: ${reason}`)
    this.name = 'ToolRegistrationError'
  }
}

/** Validate untrusted model/caller input before an executor can run. */
export function validateToolInput(key: string, input: unknown): Record<string, unknown> {
  const schema = Object.prototype.hasOwnProperty.call(INPUT_SCHEMAS, key) ? INPUT_SCHEMAS[key as ToolInputKey] : undefined
  if (!schema) throw new ToolRegistrationError(key, 'missing_input_schema')
  const parsed = schema.safeParse(input)
  if (!parsed.success) throw new ToolInputValidationError(key, parsed.error.issues)
  return parsed.data as Record<string, unknown>
}

export function getToolMeta(key: string): ToolMetadata | undefined {
  return Object.prototype.hasOwnProperty.call(META, key) ? META[key] : undefined
}

export function listToolMeta(): ToolMetadata[] {
  return Object.values(META)
}

export async function runToolWithPolicy(
  tool: ToolDefinition,
  ctx: Parameters<ToolDefinition['execute']>[0],
  input: Parameters<ToolDefinition['execute']>[1],
) {
  const meta = getToolMeta(tool.key)
  if (!meta) throw new ToolRegistrationError(tool.key, 'missing_metadata')
  const validatedInput = validateToolInput(tool.key, input)
  const attempts = meta.retryPolicy.attempts
  const backoff = meta.retryPolicy.backoffMs
  const timeout = meta.timeoutMs
  let lastErr: unknown
  for (let i = 0; i < attempts; i++) {
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined
    try {
      const race = new Promise<never>((_r, reject) =>
        (timeoutHandle = setTimeout(() => reject(new Error(`tool:${tool.key} timeout ${timeout}ms`)), timeout)),
      )
      return await Promise.race([tool.execute(ctx, validatedInput), race])
    } catch (err) {
      lastErr = err
      if (i < attempts - 1 && backoff > 0) await new Promise((r) => setTimeout(r, backoff))
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle)
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr))
}

// Kernel-only reviewed tool gate. The existing private executors use service
// credentials; broad org filters or tool metadata alone do not prove branch
// scope or permission to disclose private output to an external provider.
type ToolGateCode =
  | 'request_shape_denied'
  | 'actor_scope_denied'
  | 'capability_denied'
  | 'tool_not_allowlisted'
  | 'tool_metadata_denied'
  | 'tool_capability_held'
  | 'domain_denied'
  | 'permission_denied'
  | 'invalid_tool_input'
  | 'tool_scope_held'
  | 'tool_execution_failed'
  | 'tool_result_held'

export class KernelToolGateError extends Error {
  constructor(readonly code: ToolGateCode) {
    super('AI tool authorization denied: ' + code)
    this.name = 'KernelToolGateError'
  }
}

function ownRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return false
  return Reflect.ownKeys(value).every((key) => {
    if (typeof key !== 'string') return false
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    return !!descriptor?.enumerable && 'value' in descriptor
  })
}

const validUuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) &&
  value !== '00000000-0000-0000-0000-000000000000'

// Current actor role vocabulary from organization_members and user_roles.
// The authoritative active membership still comes from the server actor resolver.
const ORG_ROLES = new Set(['owner', 'admin', 'manager', 'employee', 'pharmacist', 'doctor', 'supplier_user', 'insurance_user', 'customer'])
const APP_ROLES = new Set(['admin', 'user', 'owner'])
function validToolActor(actor: Actor): boolean {
  return ownRecord(actor) && validUuid(actor.organizationId) && validUuid(actor.userId) &&
    (actor.branchId === null || validUuid(actor.branchId)) && ORG_ROLES.has(actor.orgRole) &&
    Array.isArray(actor.roles) && actor.roles.every((role) => typeof role === 'string' && APP_ROLES.has(role))
}

const TOOL_DOMAINS = new Set<ToolMetadata['domain']>(['catalog', 'inventory', 'ops', 'crm'])

export interface PreparedKernelTool {
  tool: ToolDefinition
  input: Record<string, unknown>
}

/** Complete every requested tool's checks before returning an execution plan. */
export function prepareRequestedKernelTools(
  actor: Actor,
  caps: CapabilityRow,
  agent: { key: string; allowed_tools: unknown },
  requested: unknown,
  resolveTool: (key: string) => ToolDefinition | undefined,
): PreparedKernelTool[] {
  if (requested === undefined) return []
  if (!ownRecord(requested)) throw new KernelToolGateError('request_shape_denied')
  const entries = Object.entries(requested)
  if (!entries.length) return []
  if (entries.length > Object.keys(META).length) throw new KernelToolGateError('request_shape_denied')
  if (!validToolActor(actor)) throw new KernelToolGateError('actor_scope_denied')
  if (caps.agent_key !== agent.key || caps.can_execute !== true || caps.can_call_tools !== true || caps.can_read !== true)
    throw new KernelToolGateError('capability_denied')
  if (!hasPermission(actor, 'ai.execute')) throw new KernelToolGateError('permission_denied')
  if (!Array.isArray(agent.allowed_tools) || agent.allowed_tools.some((key) => typeof key !== 'string'))
    throw new KernelToolGateError('tool_not_allowlisted')
  const allowed = new Set(agent.allowed_tools)
  const plan: PreparedKernelTool[] = []
  for (const [key, raw] of entries) {
    if (!allowed.has(key)) throw new KernelToolGateError('tool_not_allowlisted')
    const meta = getToolMeta(key)
    if (!meta || meta.key !== key || !Number.isSafeInteger(meta.version) || meta.version < 1 ||
        !TOOL_DOMAINS.has(meta.domain) || !Array.isArray(meta.permissions) || meta.permissions.length === 0)
      throw new KernelToolGateError('tool_metadata_denied')
    // No write or execute capability is admitted to this external dispatcher.
    if (meta.capability !== 'read') throw new KernelToolGateError('tool_capability_held')
    if (!Array.isArray(caps.allowed_domains) || !caps.allowed_domains.includes(meta.domain))
      throw new KernelToolGateError('domain_denied')
    if (!meta.permissions.every((permission) => hasPermission(actor, permission)))
      throw new KernelToolGateError('permission_denied')
    if (!ownRecord(raw)) throw new KernelToolGateError('invalid_tool_input')
    if (key === 'search_products' && 'limit' in raw &&
        (typeof raw.limit !== 'number' || !Number.isSafeInteger(raw.limit)))
      throw new KernelToolGateError('invalid_tool_input')
    let input: Record<string, unknown>
    try { input = validateToolInput(key, raw) } catch { throw new KernelToolGateError('invalid_tool_input') }
    // Only the explicit public projection is presently reviewed for this path.
    // Hold every private, mixed-scope, or future tool before any executor.
    if (key !== 'search_products' || input.publicOnly !== true)
      throw new KernelToolGateError('tool_scope_held')
    const tool = resolveTool(key)
    if (!tool || tool.key !== key || typeof tool.execute !== 'function')
      throw new KernelToolGateError('tool_metadata_denied')
    plan.push({ tool, input })
  }
  return plan
}

const publicLookupResult = z.object({
  ok: z.literal(true),
  data: z.object({
    source: z.literal('approved_public_catalog'),
    clinicalVerified: z.literal(false),
    matches: z.array(z.object({
      id: z.string().refine(validUuid),
      name_ar: z.string().nullable(),
      name_en: z.string().nullable(),
      guidePath: z.string(),
    }).strict().refine((match) => match.guidePath === '/product/' + match.id + '#medication-guide')).max(50),
    guidance: z.string(),
  }).strict(),
}).strict()

/** Never send untrusted catalog text, identifiers, raw receipts or errors to a model. */
export function reviewedPublicToolContext(result: ToolResult, input: Record<string, unknown>): string {
  if (!result || result.ok !== true) throw new KernelToolGateError('tool_execution_failed')
  const parsed = publicLookupResult.safeParse(result)
  if (!parsed.success || typeof input.limit !== 'number' ||
      parsed.data.data.matches.length > input.limit) throw new KernelToolGateError('tool_result_held')
  return JSON.stringify({
    source: 'approved_public_catalog',
    clinicalVerified: false,
    matchCount: parsed.data.data.matches.length,
    guidance: 'نتيجة عددية عامة فقط. تفاصيل الأصناف محفوظة في مسار البحث المحلي؛ لا تستنتج أسماء أو مواد فعالة أو توافر المخزون أو توصيات علاجية.',
  })
}
