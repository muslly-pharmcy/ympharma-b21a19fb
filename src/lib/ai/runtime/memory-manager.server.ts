// Reusable memory quarantine. The legacy org+agent API cannot establish
// actor isolation, client authorization, provenance, or independent review.
// Do not read or write existing memory rows until an explicit reviewed scope
// contract and authorization/consent boundary are deployed and verified.
export type MemoryLayer = 'short' | 'working' | 'long' | 'archive'

export interface MemoryWrite {
  organizationId: string
  agentKey: string
  layer: MemoryLayer
  content: string
  key?: string
  importance?: number
}

export class MemoryScopeReviewRequired extends Error {
  constructor() {
    super('MEMORY_SCOPE_REVIEW_REQUIRED')
    this.name = 'MemoryScopeReviewRequired'
  }
}

export async function remember(_rec: MemoryWrite): Promise<void> {
  throw new MemoryScopeReviewRequired()
}

export async function recall(
  _orgId: string,
  _agentKey: string,
  _layer: MemoryLayer,
  _limit = 10,
): Promise<Array<{ content: string; created_at: string; importance: number }>> {
  throw new MemoryScopeReviewRequired()
}

export async function buildContextBlock(_orgId: string, _agentKey: string): Promise<string> {
  throw new MemoryScopeReviewRequired()
}
