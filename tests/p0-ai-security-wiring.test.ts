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

  it('checks clinical evidence before tools and model generation', () => {
    const gate = kernel.indexOf("policyKey: 'clinical_evidence_required'")
    expect(gate).toBeGreaterThanOrEqual(0)
    expect(kernel).toContain("grounding.confidence !== 'verified'")
    expect(kernel).toContain('warning.source.trim().length > 0')
    expect(gate).toBeLessThan(kernel.indexOf('await runToolWithPolicy'))
    expect(gate).toBeLessThan(kernel.indexOf('await runVolition'))
    expect(gate).toBeLessThan(kernel.indexOf('await generateText'))
  })
})
