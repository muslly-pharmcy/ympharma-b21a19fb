import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
const src=readFileSync(new URL('../src/routes/_authenticated/ai-runtime.tsx',import.meta.url),'utf8')
describe('staff readiness board source binding',()=>{
 it('uses protected read-only tool listing and guards mutation itself',()=>{
  expect(src).toContain('listAvailableToolsFn')
  expect(src).toContain('if (!executionQualified)')
  expect(src).toContain('disabled={!executionQualified')
  expect(src).toContain('productionReady')
 })
 it('shows distinct registration, source test, live runtime and approval gates',()=>{
  for(const label of ['حالة التسجيل','اختبارات الدور','التشغيل الحي','الموافقة','الإحالة'])expect(src).toContain(label)
 })
})
