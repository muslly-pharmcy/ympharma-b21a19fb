// Prompt Registry — strict approval metadata and exact current prompt body.
export interface RegisteredPrompt {
  key: string
  version: number
  system_prompt: string
  guardrails: Record<string, unknown>
  output_schema: Record<string, unknown> | null
  status: 'draft' | 'approved' | 'deprecated'
  rollback_version: number | null
  approved_by: string | null
  approved_at: string | null
  evaluation_score: number | null
}

type PromptRegistryFailure =
  | 'invalid_prompt'
  | 'review_required'
  | 'lookup_failed'
  | 'not_found'
  | 'rollback_requires_history'

const FAILURES: Record<PromptRegistryFailure, string> = {
  invalid_prompt: 'approved exact version required',
  review_required: 'verified review metadata required',
  lookup_failed: 'lookup unavailable',
  not_found: 'prompt not found',
  rollback_requires_history: 'immutable reviewed historical prompt required for rollback',
}

export class PromptRegistryError extends Error {
  constructor(readonly code: PromptRegistryFailure) {
    super(`prompt-registry: ${FAILURES[code]}`)
    this.name = 'PromptRegistryError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

// PostgreSQL jsonb supplies JSON only. Reject malformed or cyclic runtime values
// rather than treating arbitrary objects/arrays as valid governance metadata.
function isJson(value: unknown, seen = new Set<object>(), depth = 0): boolean {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true
  if (typeof value === 'number') return Number.isFinite(value)
  if (typeof value !== 'object' || depth > 64 || seen.has(value)) return false
  seen.add(value)
  try {
    if (Array.isArray(value)) {
      if (Reflect.ownKeys(value).length !== value.length + 1) return false
      for (let i = 0; i < value.length; i++) {
        const descriptor = Object.getOwnPropertyDescriptor(value, String(i))
        if (!descriptor || !('value' in descriptor) || !isJson(descriptor.value, seen, depth + 1)) return false
      }
      return true
    }
    if (!isRecord(value)) return false
    return Reflect.ownKeys(value).every((key) => {
      if (typeof key !== 'string') return false
      const descriptor = Object.getOwnPropertyDescriptor(value, key)
      return !!descriptor?.enumerable && 'value' in descriptor && isJson(descriptor.value, seen, depth + 1)
    })
  } finally {
    seen.delete(value)
  }
}

const SCHEMA_TYPES = new Set(['null', 'boolean', 'object', 'array', 'number', 'integer', 'string'])

// Structural checks for common JSON Schema members only. This does not claim
// complete dialect validation or that the current provider enforces the schema.
function isSchemaShape(value: unknown): boolean {
  if (typeof value === 'boolean') return true
  if (!isRecord(value)) return false
  if ('type' in value) {
    const types = Array.isArray(value.type) ? value.type : [value.type]
    if (!types.length || types.some((type) => typeof type !== 'string' || !SCHEMA_TYPES.has(type)) ||
        new Set(types).size !== types.length) return false
  }
  if ('required' in value) {
    const required = value.required
    if (!Array.isArray(required) || required.some((item) => typeof item !== 'string') ||
        new Set(required).size !== required.length) return false
  }
  for (const key of ['properties', 'patternProperties', '$defs', 'definitions', 'dependentSchemas']) {
    if (key in value && (!isRecord(value[key]) || !Object.values(value[key]).every(isSchemaShape))) return false
  }
  for (const key of ['allOf', 'anyOf', 'oneOf', 'prefixItems']) {
    if (key in value && (!Array.isArray(value[key]) || !value[key].length || !value[key].every(isSchemaShape))) return false
  }
  for (const key of ['additionalProperties', 'unevaluatedProperties', 'not', 'if', 'then', 'else', 'contains', 'propertyNames', 'additionalItems', 'unevaluatedItems']) {
    if (key in value && !isSchemaShape(value[key])) return false
  }
  if ('items' in value && !(Array.isArray(value.items) ? value.items.every(isSchemaShape) : isSchemaShape(value.items))) return false
  for (const key of ['$ref', '$schema', '$id']) {
    if (key in value && (typeof value[key] !== 'string' || !value[key].trim())) return false
  }
  return true
}

function validKey(key: unknown): key is string {
  return typeof key === 'string' && key.length > 0 && key.trim() === key
}

function reviewedTimestamp(value: unknown): boolean {
  if (typeof value !== 'string') return false
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.exec(value)
  if (!match) return false
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3])
  const calendar = new Date(0)
  calendar.setUTCFullYear(year, month - 1, day)
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() + 1 !== month ||
      calendar.getUTCDate() !== day || Number(match[4]) > 23 || Number(match[5]) > 59 ||
      Number(match[6]) > 59) return false
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) && timestamp <= Date.now()
}

function reviewedBy(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) &&
    value !== '00000000-0000-0000-0000-000000000000'
}

export function validateApprovedPrompt(key: string, data: unknown): RegisteredPrompt {
  if (!validKey(key)) throw new PromptRegistryError('invalid_prompt')
  if (data === null) throw new PromptRegistryError('not_found')
  if (!isRecord(data) || !isJson(data)) throw new PromptRegistryError('invalid_prompt')
  const { version, system_prompt, guardrails, output_schema, rollback_version, evaluation_score } = data
  if (data.key !== key || data.status !== 'approved' ||
      typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1 ||
      typeof system_prompt !== 'string' || !system_prompt.replace(/[\s\p{Cf}]/gu, '') ||
      !isRecord(guardrails) ||
      (output_schema !== null && (!isRecord(output_schema) || !isSchemaShape(output_schema))) ||
      (rollback_version !== null && (typeof rollback_version !== 'number' || !Number.isSafeInteger(rollback_version) ||
        rollback_version < 1 || rollback_version >= version)) ||
      (evaluation_score !== null && (typeof evaluation_score !== 'number' || !Number.isFinite(evaluation_score)))) {
    throw new PromptRegistryError('invalid_prompt')
  }
  if (!reviewedBy(data.approved_by) || !reviewedTimestamp(data.approved_at)) {
    throw new PromptRegistryError('review_required')
  }
  return data as unknown as RegisteredPrompt
}

export async function loadApprovedPrompt(key: string): Promise<RegisteredPrompt> {
  if (!validKey(key)) throw new PromptRegistryError('invalid_prompt')
  try {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
    const { data, error } = await supabaseAdmin
      .from('air_prompts')
      .select('key, version, system_prompt, guardrails, output_schema, status, rollback_version, approved_by, approved_at, evaluation_score')
      .eq('key', key)
      .maybeSingle()
    if (error) throw new PromptRegistryError('lookup_failed')
    return validateApprovedPrompt(key, data)
  } catch (error) {
    if (error instanceof PromptRegistryError) throw error
    // Do not echo database messages, prompts, or credentials into caller errors.
    throw new PromptRegistryError('lookup_failed')
  }
}

export async function rollbackPrompt(_key: string): Promise<void> {
  // The existing table is keyed only by prompt key and has no independently
  // verified immutable historical body+approval. A version-number change is
  // not a rollback. Deny without accessing or updating mutable prompt records.
  throw new PromptRegistryError('rollback_requires_history')
}
