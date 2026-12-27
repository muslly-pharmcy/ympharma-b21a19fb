import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (file: string) => readFileSync(new URL('../' + file, import.meta.url), 'utf8')

describe('public prescription and OCR privacy boundary', () => {
  it('does not redirect guests to the authenticated staff Vision Lab', () => {
    const intro = read('src/shared/components/home/ToolsIntroSection.tsx')
    expect(intro).not.toContain("'/vision-lab'")
    expect(intro).toContain('مراجعة الوصفة مع الصيدلي')
    expect(intro).toContain("to: '/contact'")
  })

  it.each(['AiPrescriptionScanner', 'PrescriptionUploadModal'])('%s provides a handoff with no sensitive input or RPC', (component) => {
    const source = read('src/components/store/' + component + '.tsx')
    expect(source).toContain('PrescriptionPrivacyNotice')
    expect(source).not.toMatch(/useServerFn|FileReader|buildWhatsAppUrl|addToCart|whatsappUrl|submitPrescriptionUpload/)
  })

  it('provides a no-login, no-data handoff with a visible warning', () => {
    const notice = read('src/components/store/PrescriptionPrivacyNotice.tsx')
    expect(notice).toContain('href="/contact#contact-options"')
    expect(notice).toContain('لا ترسل')
    expect(notice).not.toMatch(/<input|<textarea|<form|FileReader|useServerFn|wa\.me/)
  })

  it('keeps the legacy OCR endpoint fail-closed without provider or catalog calls', () => {
    const source = read('src/lib/rx-scan.functions.ts')
    expect(source).not.toMatch(/callVision|getPublicSupabase|LOVABLE_API_KEY|console\./)
    expect(source).toContain('ok: false')
    expect(source).toContain('scan: null')
    expect(source).toContain('matches: []')
  })

  it('keeps the legacy guest upload endpoint fail-closed without database, storage or CRM side effects', () => {
    const source = read('src/lib/store-requests.functions.ts')
    const block = source.split('export const submitPrescriptionUpload')[1]?.split('const refillSchema')[0] ?? ''
    expect(block).toContain('throw new Error')
    expect(block).not.toMatch(/supabaseAdmin|syncCrmEvent|\.upload\(|\.insert\(|console\./)
  })
})
