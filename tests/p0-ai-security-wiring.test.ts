import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const serverFunctions = readFileSync(new URL('../src/lib/ai.functions.ts', import.meta.url), 'utf8')
const kernel = readFileSync(new URL('../src/lib/ai/runtime/kernel.server.ts', import.meta.url), 'utf8')

// Static wiring checks only. Do not substitute these for authenticated E2E
// tests, actual database policy tests, or clinical reference validation.
describe('P0 AI security wiring', () => {
  for (const name of ['listAgents', 'listAvailableToolsFn', 'invokeAgent', 'listRuns']) {
    it(`requires AI permission in ${name}`, () => {
      const start = serverFunctions.indexOf(`export const ${name} =`)
      expect(start).toBeGreaterThanOrEqual(0)
      const next = serverFunctions.indexOf('\nexport const ', start + 1)
      const body = serverFunctions.slice(start, next === -1 ? undefined : next)
      expect(body).toContain("requirePermission(actor, 'ai.execute')")
    })
  }

  it('scopes run history to the authenticated actor and organization', () => {
    const history = serverFunctions.slice(serverFunctions.indexOf('export const listRuns ='))
    expect(history).toContain(".eq('organization_id', actor.organizationId)")
    expect(history).toContain(".eq('actor_user_id', actor.userId)")
  })

  it('holds unbound clinical intent and medical profiles before any tool or model execution', () => {
    expect(kernel).toContain("agentSkill(agent.key)?.id === 'verified-medication-reference'")
    const clinicalHold = kernel.indexOf('if (intent.clinicalRisk || medicalProfile)')
    const toolStart = kernel.indexOf('prepareRequestedKernelTools(actor, caps, agent, req.toolInputs, getTool)')
    expect(clinicalHold).toBeGreaterThanOrEqual(0)
    expect(toolStart).toBeGreaterThan(clinicalHold)
    const body = kernel.slice(clinicalHold, toolStart)
    expect(body).toContain("auditDenial(actor, agent.key, 'clinical_evidence_required')")
    expect(body).toContain('throw new Error(')
    expect(kernel).not.toMatch(/(?:groundClinically|loadClientRecord|recallMemory|rememberForClient|runToolWithPolicy|runVolition|generateText)\s*\(/)
  })

  it('holds every supplied patient identifier before loading an agent or provider', () => {
    const hold = kernel.indexOf('if (req.clientId !== undefined && req.clientId !== null)')
    const load = kernel.indexOf('await loadAgent(req.agentKey)', hold)
    expect(hold).toBeGreaterThanOrEqual(0)
    expect(load).toBeGreaterThan(hold)
    const body = kernel.slice(hold, load)
    expect(body).toContain("auditDenial(actor, null, 'patient_external_generation_blocked')")
    expect(body).toContain('throw new Error(')
    expect(body).not.toContain('req.input')
    expect(body).not.toContain('await generateText')
  })

  it('does not use legacy estimated billing, raw run storage or credential activation', () => {
    expect(kernel).toContain("auditDenial(actor, agent.key, 'provider_admission_required')")
    expect(kernel).toContain('throw new ProviderAdmissionRequired()')
    expect(kernel).not.toMatch(/checkBudgets|settleBudgets|estimatedCostPerMTokenCents|LOVABLE_API_KEY|from\('air_runs'\)/)
    expect(kernel).not.toContain('denied_reason: msg')
  })
})
