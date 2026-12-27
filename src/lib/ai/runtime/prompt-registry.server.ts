// Prompt Registry — versioned prompts with approval state, guardrails, and rollback.
// Loads only APPROVED prompts at runtime; rollback = load a previous version.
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

async function admin() {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
  // Typed client — proxy preserves SupabaseClient<Database> typing.
  return supabaseAdmin
}

export function validateApprovedPrompt(key: string, data: unknown): RegisteredPrompt {
  if (!data || typeof data !== 'object') throw new Error('prompt-registry: prompt not found')
  const prompt=data as Partial<RegisteredPrompt>
  if (prompt.key !== key || prompt.status !== 'approved' || !Number.isSafeInteger(prompt.version) ||
      (prompt.version ?? 0) < 1 || typeof prompt.system_prompt !== 'string' || !prompt.system_prompt.trim()) {
    throw new Error('prompt-registry: approved exact version required')
  }
  return prompt as RegisteredPrompt
}

export async function loadApprovedPrompt(key: string): Promise<RegisteredPrompt> {
  const sb = await admin()
  const { data, error } = await sb
    .from('air_prompts')
    .select('key, version, system_prompt, guardrails, output_schema, status, rollback_version, approved_by, approved_at, evaluation_score')
    .eq('key', key)
    .maybeSingle()
  if (error) throw new Error(`prompt-registry: ${error.message}`)
  return validateApprovedPrompt(key,data)
}

export async function rollbackPrompt(_key: string): Promise<void> {
  // The current store has no independently verified immutable historical body.
  // Changing only a version number is not a rollback; require reviewed restore.
  throw new Error('prompt-registry: immutable reviewed historical prompt required for rollback')
}
