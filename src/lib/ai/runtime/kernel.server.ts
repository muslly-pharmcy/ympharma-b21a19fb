// Brain Kernel — authenticated dispatch control.
// Paid generation is held until a reviewed provider-specific admission adapter
// and v3 reservation/settlement contract are actually bound and verified.
// Standalone reviewed reference routes remain separate, not model execution.
import { requireKernelWriteReceipt } from './kernel-write-receipt'
import { agentSkill } from './agent-skill-catalog'
import type { Actor } from '../../session.server'
import { getTool, listTools } from '../tools.server'
import { loadApprovedPrompt, PromptRegistryError } from './prompt-registry.server'
import type { ModelTier } from './model-router'
import { getToolMeta, prepareRequestedKernelTools, KernelToolGateError } from './tool-registry.server'
import { loadCapabilities, requireCapability } from './capability-registry.server'
import { preflight } from './safety-layer.server'
import type { KernelCall } from './types'
import { classifyIntent, type IntentDecision } from './intent-router'
import type { VolitionTrace } from './volition.server'
import { ProviderAdmissionRequired } from './provider-admission-hold'


interface AgentRow {
  key: string
  prompt_key: string
  allowed_tools: string[]
  is_active: boolean
}

export interface KernelDispatchInput {
  agentKey: string
  input: string
  toolInputs?: Record<string, Record<string, unknown>>
  fromAgent?: string | null
  tier?: ModelTier
  /** Patient/customer linkage forces a local pharmacist handoff. */
  clientId?: string | null
  /** v3.0 — set when the request carries an image/scan (multimodal route). */
  hasImage?: boolean
  /** v3.0 — action the caller intends to execute; gated actions go to HITL. */
  actionKey?: string | null
}

export interface KernelDispatchResult {
  runId: string
  output: string
  toolsUsed: string[]
  totalTokens: number | null
  latencyMs: number
  model: string
  decision: { allowed: boolean; policyKey?: string }
  /** v3.0 observability */
  intent?: IntentDecision
  volition?: VolitionTrace | null
  clinical?: { ran: boolean; providerId: string | null; confidence: string; warnings: number; highestSeverity: string | null }
  approvalId?: string | null
  requiresApproval?: boolean
}


async function admin() {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
  // Typed client — proxy preserves SupabaseClient<Database> typing.
  return supabaseAdmin
}

type AuditCode =
  | 'patient_external_generation_blocked'
  | 'clinical_evidence_required'
  | 'prompt_registry_required'
  | 'safety_policy_denied'
  | 'tool_authorization_required'
  | 'provider_admission_required'

async function auditKernelCall(actor: Actor, verifiedAgentKey: string | null, code: AuditCode, reason: string = code) {
  // No caller-supplied identity, prompt, context, input, output, error message,
  // policy prose or provider payload crosses the audit boundary.
  const sb = await admin()
  const receipt = await sb.from('air_kernel_calls').insert({
    organization_id: actor.organizationId,
    correlation_id: actor.correlationId,
    from_agent: null,
    to_agent: verifiedAgentKey ?? 'unresolved',
    purpose: 'invoke',
    allowed: false,
    decision: {},
    policy_key: code,
    denied_reason: reason,
  }).select('id').single()
  requireKernelWriteReceipt(receipt, 'audit write')
}

async function auditDenial(actor: Actor, agentKey: string | null, code: AuditCode, reason: string = code) {
  try {
    await auditKernelCall(actor, agentKey, code, reason)
  } catch {
    console.warn('[Kernel] denial audit not confirmed')
  }
}

async function loadAgent(agentKey: string): Promise<AgentRow> {
  const sb = await admin()
  const { data, error } = await sb.from('air_agents').select('key,prompt_key,allowed_tools,is_active').eq('key', agentKey).maybeSingle()
  if (error) throw new Error('agent_registry_unavailable')
  if (!data || !data.is_active || data.key !== agentKey || !/^[a-z0-9_-]{1,100}$/.test(data.key)) throw new Error('agent not found or inactive')
  return data as unknown as AgentRow
}

export async function dispatch(actor: Actor, req: KernelDispatchInput): Promise<KernelDispatchResult> {
  const call: KernelCall = {
    fromAgent: req.fromAgent ?? null,
    toAgent: req.agentKey,
    purpose: 'invoke',
    context: { tier: req.tier ?? 'balanced' },
  }

  // The external dispatcher cannot establish reviewed patient assignment,
  // local source binding or provider consent. A supplied value (including an
  // empty/malformed ID) is patient-linked, never inferred or ignored.
  if (req.clientId !== undefined && req.clientId !== null) {
    await auditDenial(actor, null, 'patient_external_generation_blocked')
    throw new Error('استشر الصيدلي المخوّل عبر المسار السريري المحلي المعتمد.')
  }

  let agent: AgentRow
  try {
    agent = await loadAgent(req.agentKey)
  } catch {
    // A raw driver/transport error can include sensitive context.
    throw new Error('agent registry unavailable or agent not active')
  }
  let caps
  try {
    caps = await loadCapabilities(actor.organizationId, agent.key)
  } catch {
    // Unknown capability authority cannot authorize execution. Do not attach
    // a driver error as a cause that wrappers may log or persist.
    console.warn('[Kernel] capability registry unavailable; denying dispatch')
    throw new Error('capability registry unavailable')
  }
  requireCapability(caps, 'can_execute')

  // Preserve mandatory safety and reviewed prompt gates even while paid
  // generation is unavailable. Treat errors as fixed codes, not user text.
  let safety
  try {
    safety = await preflight(actor, call, req.input)
  } catch {
    await auditDenial(actor, agent.key, 'safety_policy_denied')
    throw new Error('safety policy unavailable')
  }
  if (!safety.ok) {
    await auditDenial(actor, agent.key, 'safety_policy_denied')
    throw new Error('blocked by safety layer')
  }

  try {
    await loadApprovedPrompt(agent.prompt_key)
  } catch (error) {
    if (error instanceof PromptRegistryError) {
      await auditDenial(actor, agent.key, 'prompt_registry_required', error.code)
      throw error
    }
    await auditDenial(actor, agent.key, 'prompt_registry_required')
    // No raw underlying error/cause may escape through logging wrappers.
    return Promise.reject(new Error('prompt registry unavailable'))
  }

  // Clinical intent and every medical skill profile must hand off without
  // patient data reads, tool execution or a model. No evidence is fabricated.
  const intent = classifyIntent(safety.redactedInput ?? req.input, { hasImage: req.hasImage })
  const medicalProfile = agentSkill(agent.key)?.id === 'verified-medication-reference'
  if (intent.clinicalRisk || medicalProfile) {
    await auditDenial(actor, agent.key, 'clinical_evidence_required')
    throw new Error('لا يتوفر دليل دوائي موثوق ومطابق لهذه المسألة. استشر الصيدلي المخوّل عبر المسار السريري المحلي المعتمد.')
  }

  // Validate the complete requested tool plan; do not execute any tool while
  // a provider reservation plan is absent. Public lookup routes outside this
  // external model dispatcher are unchanged.
  try {
    prepareRequestedKernelTools(actor, caps, agent, req.toolInputs, getTool)
  } catch (error) {
    const denial = error instanceof KernelToolGateError ? error : new KernelToolGateError('tool_metadata_denied')
    await auditDenial(actor, agent.key, 'tool_authorization_required', denial.code)
    throw denial
  }

  // The v3 reservation helper is staged but cannot determine approved model,
  // provider pricing/maximum spend, bounded input/output/volition usage,
  // reconciliation receipts or an actual activated DB contract. Never treat
  // a credential, browser plan, an estimated price or unknown usage as proof.
  // Throw rather than return a synthetic success/run ID: legacy wrappers
  // currently discard the kernel decision field and record success on return.
  await auditDenial(actor, agent.key, 'provider_admission_required')
  throw new ProviderAdmissionRequired()
}

export function kernelListTools() {
  return listTools().map((t) => {
    const m = getToolMeta(t.key)
    return {
      key: t.key,
      description: t.description,
      capability: m?.capability ?? null,
      owner: m?.owner ?? null,
      version: m?.version ?? null,
    }
  })
}
