import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { proposeCatalogCategory } from '../src/lib/catalog-classification-review'

test('explicit retail hair care and toothbrushes can be queued for human review', () => {
  expect(proposeCatalogCategory('بلسم للشعر المصبوغ', null).category).toBe('hygiene')
  expect(proposeCatalogCategory('علبة فرشاة أسنان صغيرة', null).category).toBe('hygiene')
  expect(proposeCatalogCategory('اسم محلي', 'Sunsilk conditioner').category).toBe('hygiene')
})

test('Balsam syrup, salves and conflicting bilingual inputs stay unclassified', () => {
  for (const name of ['بلسم 120 مل -شراب', 'فيسوفاسكي بلسم -مرهم', 'كريم بلسم الالام', 'كاترينا بلسم', 'شامبو طبي ضد القشرة', 'كيتوكونازول شامبو']) {
    expect(proposeCatalogCategory(name, null).category).toBeNull()
  }
  expect(proposeCatalogCategory('شامبو شعر', 'medicated ointment').category).toBeNull()
})

test('review endpoint is read only, scoped to the actor organization, bounded and permission checked', () => {
  const endpoint = readFileSync(new URL('../src/lib/catalog-classification-review.functions.ts', import.meta.url), 'utf8')
  expect(endpoint).toContain("requirePermission(actor, 'catalog.write')")
  expect(endpoint).toContain(".eq('organization_id', actor.organizationId)")
  expect(endpoint).toContain(".is('category_id', null)")
  expect(endpoint).toContain('.limit(PAGE_SIZE + 1)')
  expect(endpoint).not.toMatch(/\.(insert|update|delete|upsert)\s*\(/)
})
