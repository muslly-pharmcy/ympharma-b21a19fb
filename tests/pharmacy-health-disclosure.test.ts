import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const source = (name: string) =>
  readFileSync(new URL(`../src/routes/${name}.tsx`, import.meta.url), 'utf8')

describe('pharmacy health disclosures', () => {
  it('discloses legacy medication storage and temporary new planner on the offline page', () => {
    expect(source('offline')).toContain('قد تبقى بيانات المخطط القديم في المتصفح')
    expect(source('offline')).toContain('المخطط الجديد مؤقت داخل الصفحة')
    expect(source('offline')).not.toContain('أو المعلومات الصحية على الجهاز')
  })

  it('keeps legacy deletion explicit and prevents new persistence of health data', () => {
    const schedule = readFileSync(new URL('../src/shared/components/tools/SchedulePlanner.tsx', import.meta.url), 'utf8')
    expect(schedule).not.toContain('window.localStorage.setItem')
    expect(schedule).toContain("window.localStorage.removeItem('ym_med_schedule_v1')")
    expect(schedule).toContain('حذف بيانات المخطط القديم')
    expect(schedule).toContain('مسح كل المواعيد')
    expect(schedule).toContain('يفقد عند إعادة التحميل')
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
