// Central OpenAI-compatible external gateway factory. Held before construction
// so keys, model IDs, request headers or SDK retries cannot reach a transport.
import type { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import { ProviderAdmissionRequired } from './runtime/provider-admission-hold'

type HeldGatewayProvider = ReturnType<typeof createOpenAICompatible> & {
  getRunId: () => string | undefined
}
export function createLovableAiGatewayProvider(_lovableApiKey: string, _initialRunId?: string): HeldGatewayProvider {
  throw new ProviderAdmissionRequired()
}
