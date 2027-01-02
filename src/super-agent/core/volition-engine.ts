import type { InnerMonologue } from './inner-monologue'

// The old in-process singleton had no authenticated tenant/actor or approved
// scheduler. It must not retain error details/IDs, start timers at import,
// invent stock/error/payment facts, claim auto-remediation or log initiatives.
export class VolitionEngine {
  constructor(
    _innerMonologue: InnerMonologue,
    _onInitiative: (response: Record<string, unknown>) => void,
  ) {}

  reportError(_errorId: string, _errorDetails?: unknown): {
    accepted: false
    reason: 'reviewed_scope_required'
  } {
    return { accepted: false, reason: 'reviewed_scope_required' }
  }

  getErrorStats(): {
    available: false
    total: null
    resolved: null
    avgResolutionTime: null
  } {
    // Unknown is not zero. Reenable only via a verified execution worker.
    return { available: false, total: null, resolved: null, avgResolutionTime: null }
  }
}
