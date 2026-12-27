// Volition Engine (v3.0) — the explicit Thought → Plan → Critique → Execute loop.

// External planning is held pending reviewed provider budget admission.
import { ProviderAdmissionRequired } from './provider-admission-hold'
import type { ClinicalGrounding } from './clinical-rag.server'

export interface VolitionTrace {
  thought: string
  plan: string[]
  critique: string
  riskLevel: 'low' | 'moderate' | 'high' | 'critical'
  requiresHumanVerification: boolean
  advisoryOnly: boolean
  latencyMs: number
  model: string
}

const rank = ['low', 'moderate', 'high', 'critical'] as const
export function minimumClinicalRisk(severity: unknown, clinicalRisk: boolean): VolitionTrace['riskLevel'] {
  if (severity === 'critical' || severity === 'high' || severity === 'moderate') return severity
  return clinicalRisk ? 'moderate' : 'low'
}
export function resolveVolitionRisk(value: unknown, severity: unknown, clinicalRisk: boolean): VolitionTrace['riskLevel'] {
  const floor = minimumClinicalRisk(severity, clinicalRisk)
  const proposed = rank.find((risk) => risk === value) ?? floor
  return rank[Math.max(rank.indexOf(floor), rank.indexOf(proposed))]
}

/** Deterministic fallback used when the planner call fails or is skipped. */
export function fallbackTrace(clinicalRisk: boolean, latencyMs = 0): VolitionTrace {
  return {
    thought: 'Planner unavailable — proceeding with conservative defaults.',
    plan: ['Analyze request', 'Consult grounded context', 'Answer conservatively'],
    critique: 'No model-generated critique available; defaults applied.',
    riskLevel: clinicalRisk ? 'high' : 'low',
    requiresHumanVerification: clinicalRisk,
    advisoryOnly: clinicalRisk,
    latencyMs,
    model: 'fallback',
  }
}

export async function runVolition(_args: {
  apiKey: string
  input: string
  clinicalRisk: boolean
  grounding: ClinicalGrounding
  contextBlock: string
}): Promise<VolitionTrace> {
  // Fail closed: callers must not mistake a fallback for an admitted external planner.
  throw new ProviderAdmissionRequired()
}

/** Turn a trace into the system directive appended before the final generation. */
export function renderVolitionDirective(trace: VolitionTrace): string {
  const lines = [
    '### volition',
    `- thought: ${trace.thought}`,
    trace.plan.length ? `- plan:\n${trace.plan.map((s, i) => `  ${i + 1}. ${s}`).join('\n')}` : '',
    `- critique: ${trace.critique}`,
    `- risk_level: ${trace.riskLevel}`,
  ].filter(Boolean)
  if (trace.advisoryOnly) {
    lines.push('- DIRECTIVE: answer as advisory guidance only and state clinical confidence explicitly.')
  }
  if (trace.requiresHumanVerification) {
    lines.push('- DIRECTIVE: end the answer with an explicit request for pharmacist/physician verification.')
  }
  return lines.join('\n')
}
