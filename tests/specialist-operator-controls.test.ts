import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const route = readFileSync(new URL('../src/routes/_authenticated/ai-runtime.tsx', import.meta.url), 'utf8')

test('specialist shortcuts require a registered agent with its listed tools and only prepare the input', () => {
  expect(route).toContain("role.key !== 'customer_agent' && role.registered && role.missingTools.length === 0")
  const prepare = route.slice(route.indexOf('function selectAgent('), route.indexOf('<div dir="rtl"'))
  expect(prepare).toContain('setInput(trial)')
  expect(prepare).toContain('mut.reset()')
  expect(prepare).not.toMatch(/mut\.mutate|invoke\(/)
})

test('customer fallback is a staffed request and history errors do not appear as an empty history', () => {
  expect(route).toContain("role.key === 'customer_agent'")
  expect(route).toContain('<Link to="/request"')
  expect(route).toContain('runsQ.isError &&')
  expect(route).toContain('runsQ.isSuccess && runs.length === 0')
})
