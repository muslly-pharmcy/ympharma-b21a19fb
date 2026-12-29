// Central external Responses API boundary. No credential, model selection,
// caller input, telemetry, retry or failover is permitted while admission is held.
// Keep public types for existing callers. A reviewed v3 reservation/provider
// contract must replace this hold before any paid transport is enabled.
import { ProviderAdmissionRequired } from './runtime/provider-admission-hold'
import type { AiErrorClass } from './error-classify'
export { AiError } from './error-classify'
export type { AiErrorClass } from './error-classify'
export type AiBackend = 'openai' | 'gateway'

/** Strict JSON-schema tool definition, Responses-API shape. */
export interface AiToolDef {
  name: string
  description: string
  parameters: Record<string, unknown>
  strict?: boolean
}

export type AiInputItem = Record<string, unknown>

export interface AiCallOptions {
  model: string
  /** Responses-API `input[]`, already built by the caller. */
  input: AiInputItem[]
  instructions?: string
  tools?: AiToolDef[]
  /** Reasoning is opt-in; omit for fast/cheap paths. */
  reasoning?: { effort: 'low' | 'medium' | 'high'; summary?: 'auto' | 'concise' | 'detailed' }
  text?: Record<string, unknown>
  maxOutputTokens?: number
  /** Cancel only on an explicit user action — never on a timer. */
  signal?: AbortSignal
  correlationId: string
  maxRetries?: number
  /** Backend preference is not authorization; external dispatch is held. */
  backend?: AiBackend
  /** Product surface label used by unified AI observability. */
  feature?: string
}

export interface AiCallResult {
  text: string
  /** Raw `output[]` items, needed to round-trip tool calls and reasoning. */
  output: AiInputItem[]
  functionCalls: Array<{ callId: string; name: string; args: string }>
  /** Which backend actually served the call. */
  backend: AiBackend
  model: string
  latencyMs: number
  usage: { input: number; output: number; total: number }
}

// Deliberately do not read even a single property of the caller input.
export async function callOpenAi(_opts: AiCallOptions): Promise<AiCallResult> {
  throw new ProviderAdmissionRequired()
}

// A connection probe is itself a billable provider request. Report the
// explicit unavailable state instead of probing or simulating success.
export async function verifyOpenAiConnection(_correlationId = 'probe'): Promise<{
  ok: boolean
  model?: string
  latencyMs?: number
  errorClass?: AiErrorClass | 'provider_admission_required'
}> {
  return { ok: false, errorClass: new ProviderAdmissionRequired().code }
}
