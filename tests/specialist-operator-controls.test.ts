import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { specialistReadiness } from '../src/lib/ai/runtime/specialist-readiness'

const route = readFileSync(new URL('../src/routes/_authenticated/ai-runtime.tsx', import.meta.url), 'utf8')
const pharmacy = { key: 'pharmacy_assistant', is_active: true, allowed_tools: ['search_products'] }

test('registered specialist review shortcuts only prepare the input; they do not imply live execution', () => {
  const start = route.indexOf('{role.registered && (')
  const end = route.indexOf("{role.key === 'customer_agent'", start)
  expect(start).toBeGreaterThan(-1)
  expect(end).toBeGreaterThan(start)
  const shortcut = route.slice(start, end)
  expect(shortcut).toContain('onClick={() => selectAgent(role.key)}')
  expect(shortcut).toContain('راجع ملف المهارة دون تشغيل')
  expect(shortcut).not.toMatch(/mut\.mutate|invoke\(/)
  const prepare = route.slice(route.indexOf('function selectAgent('), route.indexOf('<div dir="rtl"'))
  expect(prepare).toContain('setInput(trial)')
  expect(prepare).toContain('mut.reset()')
  expect(prepare).not.toMatch(/mut\.mutate|invoke\(/)
})

test('missing scope, capability, approval, evidence or tool readiness cannot unlock invocation', () => {
  expect(route).toContain('const currentRole = roles.find((role) => role.key === currentKey)')
  expect(route).toContain('const executionQualified = Boolean(currentRole?.productionReady)')
  expect(route).toContain('disabled={!executionQualified || !current || !input.trim() || mut.isPending}')
  const mutation = route.slice(route.indexOf('mutationFn: async'), route.indexOf('onError:'))
  const guard = mutation.indexOf('if (!executionQualified) throw')
  const invocation = mutation.indexOf('return invoke(')
  expect(guard).toBeGreaterThan(-1)
  expect(invocation).toBeGreaterThan(guard)

  const current = specialistReadiness([pharmacy], [{ key: 'search_products' }]).find((role) => role.key === pharmacy.key)!
  expect(current).toMatchObject({ registered: true, toolGate: 'pass', productionReady: false, runtimeVerified: false, sourceTested: false })
  for (const id of ['scope', 'capability', 'approval', 'source', 'independent_review', 'live_runtime']) {
    expect(current.gates.find((gate) => gate.id === id)).toMatchObject({ status: 'unverified' })
  }
  const unavailableTools = specialistReadiness([pharmacy], null).find((role) => role.key === pharmacy.key)!
  expect(unavailableTools).toMatchObject({ toolGate: 'unknown', productionReady: false })
  const missingTools = specialistReadiness([{ ...pharmacy, allowed_tools: [] }], [{ key: 'search_products' }]).find((role) => role.key === pharmacy.key)!
  expect(missingTools).toMatchObject({ toolGate: 'blocked', missingTools: ['search_products'], productionReady: false })
  const unknownTools = specialistReadiness([pharmacy], []).find((role) => role.key === pharmacy.key)!
  expect(unknownTools).toMatchObject({ toolGate: 'blocked', unknownTools: ['search_products'], productionReady: false })
})

test('customer fallback is a staffed request and history errors do not appear as an empty history', () => {
  expect(route).toContain("role.key === 'customer_agent'")
  expect(route).toContain('<Link to="/request"')
  expect(route).toContain('runsQ.isError &&')
  expect(route).toContain('runsQ.isSuccess && runs.length === 0')
})
