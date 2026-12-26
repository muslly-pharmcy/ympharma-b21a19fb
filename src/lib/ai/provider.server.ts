// YmPharma Intelligence Layer — the ONE canonical server-side OpenAI gateway.
//
// Every AI call in the application goes through this module. No component,
// hook or route may call an AI provider directly.
//
// Security contract:
// - OPENAI_API_KEY is read inside functions (never at module scope, never VITE_*).
// - The key is never returned, logged, or included in an error message.
// - Errors are mapped to safe application-level classes before leaving the module.
//
// Transport contract:
// - Always streams on the wire (`stream: true`) even when the caller only wants
//   the final text. Buffered reasoning calls get severed by the platform at ~2min,
//   are billed anyway, and get silently re-sent.
// - Retry only an explicit rate-limit rejection; uncertain accepted requests are not replayed.

const OPENAI_RESPONSES_URL = 'https://api.openai.com/v1/responses'
const GATEWAY_RESPONSES_URL = 'https://ai.gateway.lovable.dev/v1/responses'

/**
 * Two interchangeable backends for the SAME OpenAI Responses API:
 * - 'openai'  → the project's own OPENAI_API_KEY (direct billing)
 * - 'gateway' → the managed AI gateway (same models, prefixed ids)
 * Backend policy can lock the deployment to one provider. Legacy failover
 * remains available only where the deployment allows it.
 */
export type AiBackend = 'openai' | 'gateway'

import {
  AiError,
  classifyAiFailure,
  shouldFailoverAiError,
  type AiErrorClass,
} from './error-classify'

export { AiError }
export type { AiErrorClass }

const classify = classifyAiFailure
const shouldFailover = shouldFailoverAiError


interface BackendConfig {
  url: string
  headers: Record<string, string>
  model: string
}

function resolveBackend(
  backend: AiBackend,
  model: string,
  correlationId: string,
): BackendConfig {
  const bare = model.replace(/^openai\//, '')
  if (backend === 'openai') {
    const key = process.env['OPENAI_API_KEY']
    if (!key) throw new AiError('missing_key', 'OPENAI_API_KEY is not configured', 500, correlationId)
    return {
      url: OPENAI_RESPONSES_URL,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      model: bare,
    }
  }
  const key = process.env['LOVABLE_API_KEY']
  if (!key) throw new AiError('missing_key', 'managed gateway key is not configured', 500, correlationId)
  return {
    url: GATEWAY_RESPONSES_URL,
    headers: {
      'Content-Type': 'application/json',
      'Lovable-API-Key': key,
      'X-Lovable-AIG-SDK': 'fetch',
    },
    model: `openai/${bare}`,
  }
}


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
  /** Preferred backend, subject to the server deployment policy. */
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

interface StreamAccumulator {
  text: string
  completed?: Record<string, unknown>
  /** Stream-level failure: the HTTP status is 200 but the run failed mid-stream. */
  streamError?: boolean
}

async function consumeSse(res: Response, signal?: AbortSignal): Promise<StreamAccumulator> {
  const acc: StreamAccumulator = { text: '' }
  const reader = res.body?.getReader()
  if (!reader) return acc
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      if (signal?.aborted) break
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let boundary: RegExpExecArray | null
      while ((boundary = /\r?\n\r?\n/.exec(buffer)) !== null) {
        const chunk = buffer.slice(0, boundary.index)
        buffer = buffer.slice(boundary.index + boundary[0].length)
        for (const line of chunk.split(/\r?\n/)) {
          if (!line.startsWith('data:')) continue
          const payload = line.slice(5).trim()
          if (!payload || payload === '[DONE]') continue
          try {
            const evt = JSON.parse(payload) as {
              type?: string
              delta?: string
              response?: Record<string, unknown>
              error?: { code?: string; type?: string; message?: string }
            }
            if (evt.type === 'response.output_text.delta' && typeof evt.delta === 'string') {
              acc.text += evt.delta
            } else if (evt.type === 'response.completed' && evt.response) {
              if (acc.completed) acc.streamError = true
              acc.completed = evt.response
            } else if (evt.type === 'error' || evt.type === 'response.failed' || evt.type === 'response.incomplete') {
              acc.streamError = true
            }
          } catch {
            // A malformed data event cannot prove successful completion.
            acc.streamError = true
          }
        }
      }
      if (acc.streamError || acc.completed) break
    }
  } finally {
    try {
      await reader.cancel()
    } catch {
      /* stream already closed */
    }
  }
  return acc
}

/**
 * Single canonical AI call. Streams on the wire, returns the completed result.
 * Tries the preferred backend, then automatically fails over to the other one
 * when the first is unusable (no credit / bad key). Never throws a raw provider
 * error — always an AiError.
 */
export async function callOpenAi(opts: AiCallOptions): Promise<AiCallResult> {
  const policy = process.env['AI_RESPONSES_BACKEND_POLICY']
  if (policy && !['openai-only', 'gateway-only', 'legacy-failover'].includes(policy))
    throw new AiError('invalid_request', 'AI backend policy is invalid', 500, opts.correlationId)
  const locked: AiBackend | null = policy === 'openai-only' ? 'openai' : policy === 'gateway-only' ? 'gateway' : null
  if (locked && opts.backend && opts.backend !== locked)
    throw new AiError('forbidden', 'AI backend not permitted by server policy', 403, opts.correlationId)
  const order: AiBackend[] = locked ? [locked] :
    opts.backend === 'gateway' ? ['gateway', 'openai'] : ['openai', 'gateway']

  const feature = opts.feature ?? 'unlabelled'
  const { recordAiCall } = await import('./observability.server')

  let lastError: AiError | null = null
  for (const backend of order) {
    try {
      const result = await callBackend(backend, opts)
      void recordAiCall({
        feature,
        model: result.model,
        backend: result.backend,
        ok: true,
        latencyMs: result.latencyMs,
        tokensIn: result.usage.input,
        tokensOut: result.usage.output,
        toolCalls: result.functionCalls.length,
        correlationId: opts.correlationId,
      })
      return result
    } catch (e) {
      const err = e as AiError
      void recordAiCall({
        feature,
        model: opts.model,
        backend,
        ok: false,
        errorClass: err.klass,
        correlationId: opts.correlationId,
      })
      if (err.klass === 'aborted') throw err
      lastError = err
      if (!shouldFailover(err.klass) || ![401, 402, 403, 429].includes(err.status) && err.klass !== 'missing_key') throw err
      // Fall through to the next backend — same request shape, different provider.
    }
  }
  throw lastError ?? new AiError('upstream', 'AI call failed', 502, opts.correlationId)
}

async function callBackend(backend: AiBackend, opts: AiCallOptions): Promise<AiCallResult> {
  const cfg = resolveBackend(backend, opts.model, opts.correlationId)
  const maxRetries = opts.maxRetries ?? 2
  if (!Number.isInteger(maxRetries) || maxRetries < 0 || maxRetries > 3)
    throw new AiError('invalid_request', 'Invalid retry limit', 400, opts.correlationId)
  const started = Date.now()

  const body: Record<string, unknown> = {
    model: cfg.model,
    input: opts.input,
    stream: true,
    store: false,
  }
  if (opts.instructions) body['instructions'] = opts.instructions
  if (opts.tools?.length) {
    body['tools'] = opts.tools.map((t) => ({
      type: 'function',
      name: t.name,
      description: t.description,
      parameters: t.parameters,
      strict: t.strict ?? true,
    }))
  }
  if (opts.reasoning) {
    body['reasoning'] = { effort: opts.reasoning.effort, summary: opts.reasoning.summary ?? 'auto' }
    body['include'] = ['reasoning.encrypted_content']
  }
  if (opts.text) body['text'] = opts.text
  if (opts.maxOutputTokens) body['max_output_tokens'] = opts.maxOutputTokens

  let lastError: AiError | null = null

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (opts.signal?.aborted) throw new AiError('aborted', 'aborted by caller', 499, opts.correlationId)
    let res: Response
    try {
      res = await fetch(cfg.url, {
        method: 'POST',
        headers: cfg.headers,
        body: JSON.stringify(body),
        signal: opts.signal,
        redirect: 'error',
      })
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        throw new AiError('aborted', 'aborted by caller', 499, opts.correlationId)
      }
      lastError = new AiError('network', 'network failure reaching AI provider', 502, opts.correlationId)
      // Network failure may happen after the provider accepted and billed the request.
      throw lastError
    }

    if (!res.ok) {
      // Body may contain the request echo — read it but never surface it verbatim.
      let detail = ''
      try {
        detail = (await res.text()).slice(0, 400)
      } catch {
        /* ignore */
      }
      const klass = classify(res.status, detail)
      lastError = new AiError(klass, `${backend} ${res.status}`, res.status, opts.correlationId)
      if (res.status === 429 && klass === 'rate_limited' && attempt < maxRetries) {
        await sleep(backoffMs(attempt))
        continue
      }
      throw lastError
    }

    let acc: StreamAccumulator
    try {
      acc = await consumeSse(res, opts.signal)
    } catch {
      if (opts.signal?.aborted) throw new AiError('aborted', 'aborted by caller', 499, opts.correlationId)
      throw new AiError('upstream', 'AI stream interrupted; completion unverified', 502, opts.correlationId)
    }
    if (opts.signal?.aborted) throw new AiError('aborted', 'aborted by caller', 499, opts.correlationId)
    // Once a successful HTTP response starts streaming, a failed/incomplete
    // result is ambiguous for billing and must never be replayed or failed over.
    const completed = acc.completed
    if (acc.streamError || !completed || completed['status'] !== 'completed' ||
        !Array.isArray(completed['output']) || !completed['output'].every(item => typeof item === 'object' && item !== null && !Array.isArray(item))) {
      throw new AiError('upstream', 'AI stream did not prove completion', 502, opts.correlationId)
    }
    const output = completed['output'] as AiInputItem[]
    const usageRaw = completed['usage'] as Record<string, unknown> | undefined
    const safeToken = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0
    const inputTokens = usageRaw?.['input_tokens'], outputTokens = usageRaw?.['output_tokens'], totalTokens = usageRaw?.['total_tokens']
    if (!safeToken(inputTokens) || !safeToken(outputTokens) || !safeToken(totalTokens) || inputTokens + outputTokens !== totalTokens) {
      throw new AiError('upstream', 'AI usage could not be verified', 502, opts.correlationId)
    }
    const functionCalls = output
      .filter((i) => i['type'] === 'function_call')
      .map((i) => ({
        callId: String(i['call_id'] ?? ''),
        name: String(i['name'] ?? ''),
        args: String(i['arguments'] ?? '{}'),
      }))

    let text = acc.text
    if (!text && typeof completed['output_text'] === 'string') text = completed['output_text'] as string

    return {
      text,
      output,
      functionCalls,
      backend,
      model: String(completed['model'] ?? cfg.model),
      latencyMs: Date.now() - started,
      usage: {
        input: inputTokens,
        output: outputTokens,
        total: totalTokens,
      },
    }
  }

  throw lastError ?? new AiError('upstream', 'AI call failed', 502, opts.correlationId)
}


function backoffMs(attempt: number): number {
  return Math.min(4000, 400 * 2 ** attempt) + Math.floor(Math.random() * 250)
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

/** Server-side connectivity probe. Returns status only — never the key. */
export async function verifyOpenAiConnection(correlationId = 'probe'): Promise<{
  ok: boolean
  model?: string
  latencyMs?: number
  errorClass?: AiErrorClass
}> {
  try {
    const r = await callOpenAi({
      model: 'gpt-5.6-luna',
      input: [{ role: 'user', content: [{ type: 'input_text', text: 'reply with: ok' }] }],
      correlationId,
      maxRetries: 0,
      maxOutputTokens: 16,
    })
    return { ok: true, model: r.model, latencyMs: r.latencyMs }
  } catch (e) {
    const err = e as AiError
    return { ok: false, errorClass: err.klass ?? 'upstream' }
  }
}

