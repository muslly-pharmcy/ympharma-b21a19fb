import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const source = (name: string) =>
  readFileSync(new URL(`../src/routes/${name}.tsx`, import.meta.url), 'utf8')

describe('pharmacy health disclosures', () => {
  it('does not deny local medication storage on the offline page', () => {
    expect(source('offline')).toContain('يحفظ مخطط الأدوية أسماء الأدوية والجرعات التي تدخلها في هذا المتصفح')
    expect(source('offline')).not.toContain('أو المعلومات الصحية على الجهاز')
  })

  it('points users of shared browsers to the existing delete action', () => {
    const schedule = source('tools.schedule')
    expect(schedule).toContain('window.localStorage.setItem')
    expect(schedule).toContain('تجنّب إدخالها على جهاز مشترك')
    expect(schedule).toContain('استخدم زر الحذف بجواره')
    expect(schedule).toContain('aria-label={`حذف ${med.name}`}')
  })

  it('acknowledges a recorded request rather than promising a response time', () => {
    const route = source('request')
    expect(route).toContain("import { RequestPage } from '@/components/store/MedicalRequestPage'")
    expect(route).toContain('component: RequestPage')
    const request = readFileSync(new URL('../src/components/store/MedicalRequestPage.tsx', import.meta.url), 'utf8')
    expect(request).toContain('تم تسجيل طلبك')
    expect(request).toContain('لا يوجد وقت رد مضمون')
    expect(request).not.toContain('خلال دقائق')
  })
})
