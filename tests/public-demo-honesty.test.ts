import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const source = (relative: string) => readFileSync(new URL(relative, import.meta.url), 'utf8')

describe('public pharmacy demos do not pose as live services', () => {
  it('routes to product search or pharmacist contact, without fake execution or medical input', () => {
    const page = source('../src/pages/AIChat.tsx')
    expect(page).toContain("to: '/search'")
    expect(page).toContain('to="/contact"')
    expect(page).toContain('ولا تدخل وصفة أو اسم مريض')
    expect(page).not.toMatch(/useAI|sendMessage|useSpeechRecognition|AI SUN/)
  })

  it('protects operational data and removes hardcoded live-looking numbers', () => {
    const page = source('../src/pages/MissionControl.tsx')
    expect(page).toContain('to="/ai-runtime"')
    expect(page).toContain('البيانات الحية وسجلات الوكلاء ليست معروضة')
    expect(page).not.toMatch(/systemStats|kpiCards|tasksCompleted|1,250,000/)
  })
})
