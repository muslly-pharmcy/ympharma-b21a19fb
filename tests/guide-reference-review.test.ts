import { describe,it,expect } from 'vitest'
import { readFileSync } from 'node:fs'
const source=readFileSync(new URL('../src/lib/guide-reference-review.functions.ts',import.meta.url),'utf8')
const view=readFileSync(new URL('../src/components/catalog/GuideReferenceReview.tsx',import.meta.url),'utf8')
const sql=readFileSync(new URL('../scripts/sql/guide-reference-stage.sql',import.meta.url),'utf8')
describe('read-only guide review isolation',()=>{
 it('uses a caller-scoped authenticated client and server-resolved organization',()=>{
  expect(source).toContain('.middleware([guideReviewNoStore,requireSupabaseAuth])')
  expect(source).toContain("setResponseHeader('Cache-Control', 'private, no-store')")
  expect(source).toContain("requirePermission(actor, 'catalog.read')")
  expect(source).toContain("['owner','admin','manager']")
  expect(source.match(/\.eq\('organization_id',\s*organizationId\)/g)).toHaveLength(3)
  expect(source.match(/\.eq\('batch_id',batch.id\)/g)).toHaveLength(2)
  expect(source).not.toMatch(/supabaseAdmin|\.insert\(|\.update\(|\.delete\(/)
 })
 it('limits and orders each result with exact count, read only',()=>{
  expect(source).toContain(".order('source_id',{ascending:true}).range((data.page-1)*50,data.page*50-1)")
  expect(source).toContain("count:'exact'")
  expect(source).toContain('input.parse(raw)')
  expect(source).toContain("data.search.replace(/[\\\\%_]/g, '\\\\$&')")
 })
 it('makes incomplete or unverified source rows informational, not stock or selling price',()=>{
  expect(sql).toContain('CHECK(NOT verified_identity)')
  expect(sql).toContain('CHECK(NOT auto_publish)')
  expect(sql).toContain("state='review_ready'")
  expect(sql).toContain("m.status='active'")
  expect(view).toContain('لا تعني سعر بيع أو توفرًا حاليًا')
  expect(view).not.toMatch(/dangerouslySetInnerHTML|document\.write/)
 })
})
