import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { z } from 'zod'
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

  it('does not advertise unavailable guest uploads across storefront entry points', () => {
    expect(read('src/components/store/HeroBanner.tsx')).not.toContain('ارفع وصفتك')
    expect(read('src/components/store/HeroBanner.tsx')).toContain('مراجعة الوصفة مع الصيدلي')
    expect(read('src/shared/components/FloatingContactButtons.tsx')).toContain('مراجعة الوصفة')
    expect(read('src/shared/components/FloatingContactButtons.tsx')).not.toContain('رفع الوصفة')
    expect(read('src/routes/about.tsx')).not.toContain('ارفع الوصفة')
  })

  it('keeps onboarding, home metadata and request copy truthful', () => {
    const tour = read('src/components/store/OnboardingModal.tsx')
    expect(tour).toContain('مراجعة الوصفة مع الصيدلي')
    expect(tour).toContain('رفع الصور والقراءة الآلية غير متاحين حاليًا')
    expect(tour).toContain('ليست خدمة طوارئ')
    expect(tour).not.toMatch(/قارئ الروشتات|يستخرج الأدوية والجرعات|وضع الطوارئ اللحظي|أولوية قصوى|إرسال الطلب فوراً/)
    const home = read('src/routes/index.tsx')
    expect(home).not.toContain('ارفع وصفتك')
    expect(home).toContain('تواصل مع الصيدلي لمراجعة الوصفة')
    const tools = read('src/shared/components/home/ToolsIntroSection.tsx')
    expect(tools).not.toContain('خلال دقائق')
    expect(tools).toContain('تأكيد التوفر')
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

/** Run the actual endpoint handler with only framework plumbing injected.
 * Any attempt to load a provider, database, or external connector throws.
 */
function loadHeldEndpoints(file: string) {
  type Handler = (context: { data: unknown }) => Promise<unknown>
  type Validator = (raw: unknown) => unknown
  function createServerFn() {
    let validate: Validator | undefined
    const chain = {
      middleware: () => chain,
      validator: (fn: Validator) => { validate = fn; return chain },
      handler: (fn: Handler) => (input: { data: unknown }) =>
        fn({ data: validate ? validate(input.data) : input.data }),
    }
    return chain
  }
  const dependencies: Record<string, unknown> = {
    '@tanstack/react-start': { createServerFn },
    zod: { z },
    '@/integrations/supabase/auth-middleware': { requireSupabaseAuth: () => {} },
  }
  const exports: Record<string, (input: { data: unknown }) => Promise<unknown>> = {}
  const requireMock = (id: string) => {
    if (Object.prototype.hasOwnProperty.call(dependencies, id)) return dependencies[id]
    throw new Error('Unexpected dependency: ' + id)
  }
  const compiled = ts.transpileModule(read(file), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    reportDiagnostics: true,
  })
  expect(compiled.diagnostics ?? []).toEqual([])
  runInNewContext(compiled.outputText, { exports, module: { exports }, require: requireMock })
  return exports
}

describe('legacy server handler privacy hold (synthetic)', () => {
  it.each(['prescription', 'lab'])('refuses %s OCR without ever loading a provider', async (mode) => {
    const { scanPrescriptionImage } = loadHeldEndpoints('src/lib/rx-scan.functions.ts')
    const result = await scanPrescriptionImage!({ data: {
      imageData: 'data:image/png;base64,' + 'A'.repeat(64),
      mode,
    } })
    expect(result).toMatchObject({ ok: false, scan: null, matches: [] })
  })

  it.each([false, true])('refuses guest intake with file present = %s, without opening storage or CRM', async (withFile) => {
    const { submitPrescriptionUpload } = loadHeldEndpoints('src/lib/store-requests.functions.ts')
    await expect(submitPrescriptionUpload!({ data: {
      fullName: 'Synthetic Test',
      phone: '00000000',
      notes: 'Synthetic',
      ...(withFile ? { fileName: 'synthetic.png', fileData: 'data:image/png;base64,' + 'A'.repeat(64) } : {}),
    } })).rejects.toThrow('رفع الوصفات غير متاح')
  })
})
