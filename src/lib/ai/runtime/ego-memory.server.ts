// Patient-linked reusable memory is on hold. Organization ID and a client ID
// are not proof of patient assignment, branch access, consent, or provider
// authorization. Preserve type contracts for future scoped local clinical
// work, but do not access a patient record or expose history to a model.
export interface ClientRecord {
  clientId: string
  displayName: string | null
  allergies: string[]
  chronicConditions: string[]
  medicationHistory: string[]
  preferences: Record<string, unknown>
  recentInteractions: string[]
}

const HANDOFF = 'استشر الصيدلي المخوّل عبر المسار السريري المحلي المعتمد.'

export async function loadClientRecord(_orgId: string, _clientId: string): Promise<ClientRecord | null> {
  throw new Error(HANDOFF)
}

// Even a manually supplied record cannot become external prompt context.
export function renderClientRecordBlock(_rec: ClientRecord): string {
  throw new Error(HANDOFF)
}

export async function rememberForClient(_args: {
  organizationId: string
  clientId: string
  agentKey: string
  content: string
  key?: string
  importance?: number
  layer?: 'short' | 'working' | 'long'
}): Promise<void> {
  throw new Error(HANDOFF)
}
