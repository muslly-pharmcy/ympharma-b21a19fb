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

  it('holds unbound clinical intent and medical profiles before tools and model generation', () => {
    const gate = kernel.indexOf("policyKey: 'clinical_evidence_required'")
    expect(gate).toBeGreaterThanOrEqual(0)
    expect(kernel).toContain("confidence: 'unverified', block: ''")
    expect(kernel).toContain("agentSkill(agent.key)?.id === 'verified-medication-reference'")
    const clinicalHold = kernel.indexOf('if (intent.clinicalRisk || medicalProfile)')
    const toolStart = kernel.indexOf('// 6. Tool context')
    expect(clinicalHold).toBeGreaterThanOrEqual(0)
    expect(gate).toBeGreaterThan(clinicalHold)
    expect(toolStart).toBeGreaterThan(gate)
    expect(kernel.slice(clinicalHold, toolStart)).toContain('throw new Error(reason)')
    expect(kernel.slice(clinicalHold, toolStart)).toContain("auditKernelCall(actor, call, false")
    expect(kernel).not.toMatch(/await\s+(groundClinically|loadClientRecord|recallMemory|rememberForClient)\s*\(/)
    expect(gate).toBeLessThan(kernel.indexOf('await runToolWithPolicy'))
    expect(gate).toBeLessThan(kernel.indexOf('await runVolition'))
    expect(gate).toBeLessThan(kernel.indexOf('await generateText'))
  })

  it('holds every supplied patient identifier before loading an agent or provider', () => {
    const hold = kernel.indexOf('if (req.clientId !== undefined && req.clientId !== null)')
    const apiKey = kernel.indexOf('const apiKey = process.env.LOVABLE_API_KEY', hold)
    expect(hold).toBeGreaterThanOrEqual(0)
    expect(apiKey).toBeGreaterThan(hold)
    const body = kernel.slice(hold, apiKey)
    expect(body).toContain("policyKey: 'patient_external_generation_blocked'")
    expect(body).toContain('throw new Error(')
    expect(body).not.toContain('req.input')
    expect(body).not.toContain('await loadAgent')
    expect(body).not.toContain('await generateText')
  })
})
