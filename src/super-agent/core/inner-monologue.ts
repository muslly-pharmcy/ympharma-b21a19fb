import type { Constitution } from './constitution'

export type ThoughtPhase = 'observe' | 'orient' | 'decide' | 'act' | 'reflect'

export interface Thought {
  phase: ThoughtPhase
  content: string
  timestamp: Date
  confidence: number
}

export interface MonologueContext {
  criticalItems?: unknown[]
  activeAlerts?: unknown[]
  activeErrors?: Array<{ id?: string; [key: string]: unknown }>
  isHighRisk?: boolean
  [key: string]: unknown
}

// Legacy singleton has no verified actor/tenant/review binding. No raw
// intent, context, thoughts or cross-request transcript may be retained.
export class InnerMonologue {
  constructor(_constitution: Constitution) {}

  async think(_context: MonologueContext, _intent: string): Promise<Thought> {
    return {
      phase: 'reflect',
      content: 'مسار التفكير غير متاح حتى اعتماد نطاق الصلاحية.',
      timestamp: new Date(),
      confidence: 0,
    }
  }

  getRecentThoughts(): Thought[] {
    return []
  }

  getFullTranscript(): string {
    return ''
  }
}
