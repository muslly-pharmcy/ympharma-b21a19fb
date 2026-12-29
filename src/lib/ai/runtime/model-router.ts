// Policy-driven model selection. No if/else on business identity.
// The router maps a *tier* + optional cost/latency hints to a concrete Gateway model id.
// Callers ask for a tier; the router chooses the model. This is what keeps the Brain
// model-agnostic: swapping a model = one row here.
import type { ModelTier } from './types'
export type { ModelTier } from './types'

interface RoutingCandidate {
  model: string
  tier: ModelTier
  costPerMTokenCents: number     // rough — feeds Budget Engine estimates
  avgLatencyMs: number           // rough — feeds Budget Engine and monitoring
  supportsVision: boolean
}

// Curated allowlist (must match ai-models-chat catalog).
const CATALOG: readonly RoutingCandidate[] = Object.freeze(([
  { model: 'google/gemini-3-flash-preview',  tier: 'fast',     costPerMTokenCents: 15,  avgLatencyMs: 900,  supportsVision: true  },
  { model: 'google/gemini-3.1-flash-lite',   tier: 'fast',     costPerMTokenCents: 8,   avgLatencyMs: 700,  supportsVision: true  },
  { model: 'google/gemini-3.5-flash',        tier: 'balanced', costPerMTokenCents: 25,  avgLatencyMs: 1400, supportsVision: true  },
  { model: 'google/gemini-2.5-pro',          tier: 'deep',     costPerMTokenCents: 120, avgLatencyMs: 3200, supportsVision: true  },
  { model: 'google/gemini-3.1-pro-preview',  tier: 'deep',     costPerMTokenCents: 140, avgLatencyMs: 3400, supportsVision: true  },
  { model: 'openai/gpt-5.4-nano',            tier: 'fast',     costPerMTokenCents: 20,  avgLatencyMs: 900,  supportsVision: true  },
  { model: 'openai/gpt-5.4-mini',            tier: 'balanced', costPerMTokenCents: 60,  avgLatencyMs: 1600, supportsVision: true  },
  { model: 'openai/gpt-5.5',                 tier: 'deep',     costPerMTokenCents: 250, avgLatencyMs: 4200, supportsVision: true  },
  // Vision tier — multimodal perception (prescriptions, lab results, scans).
  { model: 'google/gemini-3.5-flash',        tier: 'vision',   costPerMTokenCents: 25,  avgLatencyMs: 1600, supportsVision: true  },
  { model: 'google/gemini-2.5-pro',          tier: 'vision',   costPerMTokenCents: 120, avgLatencyMs: 3400, supportsVision: true  },
] satisfies RoutingCandidate[]).map((candidate) => Object.freeze(candidate)))

export interface RouteRequest {
  tier: ModelTier
  needsVision?: boolean
  maxLatencyMs?: number
  maxCostPerMTokenCents?: number
  prefer?: string                     // exact pin within all requested constraints
}

export interface RouteResult {
  model: string
  estimatedLatencyMs: number
  estimatedCostPerMTokenCents: number
  reason: string
}

export class ModelRoutingError extends Error {
  constructor() {
    super('No reviewed model matches the requested routing constraints')
    this.name = 'ModelRoutingError'
  }
}

const validLimit = (value: unknown): boolean => value === undefined ||
  (typeof value === 'number' && Number.isFinite(value) && value >= 0)

// Catalog costs/latencies are estimates, not an enforceable reservation.
// Unknown pins and infeasible limits must not silently widen model selection.
export function routeModel(req: RouteRequest): RouteResult {
  if (!req || !['fast', 'balanced', 'deep', 'vision'].includes(req.tier) ||
      (req.needsVision !== undefined && typeof req.needsVision !== 'boolean') ||
      !validLimit(req.maxLatencyMs) || !validLimit(req.maxCostPerMTokenCents) ||
      (req.prefer !== undefined && (typeof req.prefer !== 'string' || !req.prefer.trim() || req.prefer !== req.prefer.trim())))
    throw new ModelRoutingError()
  const eligible = CATALOG
    .filter((c) => c.tier === req.tier)
    .filter((c) => !(req.needsVision || req.tier === 'vision') || c.supportsVision)
    .filter((c) => req.maxLatencyMs === undefined || c.avgLatencyMs <= req.maxLatencyMs)
    .filter((c) => req.maxCostPerMTokenCents === undefined || c.costPerMTokenCents <= req.maxCostPerMTokenCents)
    .filter((c) => req.prefer === undefined || c.model === req.prefer)
  const pick = eligible.sort((a, b) =>
    a.costPerMTokenCents - b.costPerMTokenCents || a.avgLatencyMs - b.avgLatencyMs || a.model.localeCompare(b.model))[0]
  if (!pick) throw new ModelRoutingError()
  return {
    model: pick.model,
    estimatedLatencyMs: pick.avgLatencyMs,
    estimatedCostPerMTokenCents: pick.costPerMTokenCents,
    reason: req.prefer ? 'pinned' : 'policy',
  }
}

export const MODEL_CATALOG = CATALOG
