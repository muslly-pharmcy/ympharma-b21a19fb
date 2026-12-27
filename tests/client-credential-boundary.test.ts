import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { diagnosticPhase } from '../src/lib/admin/diagnostic-status'
const read = (path: string) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

describe('client/server credential boundaries', () => {
  it('runs environment validation in the actual server entry only', () => {
    expect(read('src/start.ts')).not.toContain('env-check.server')
    expect(read('src/server.ts')).toContain("import { validateCloudEnv } from '@/lib/env-check.server'")
    expect(read('src/server.ts')).toContain('validateCloudEnv()')
  })
  it('returns held diagnostics without disclosing privileged backend configuration', () => {
    for (const path of ['src/routes/_authenticated/admin-diagnostics.tsx','src/routes/_authenticated/admin.phoenix-report.tsx','src/routes/_authenticated/admin.titanos-report.tsx']) {
      expect(read(path)).not.toMatch(/\bSUPABASE_SERVICE_ROLE_KEY\b|\bservice_role\b/)
    }
    for (const path of ['src/lib/admin/phoenix.functions.ts','src/lib/admin/titanos.functions.ts']) {
      expect(read(path)).toContain('readDiagnosticReport')
      expect(read(path)).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY|privilegedBackendConfigured|supabaseAdmin|process\.env/)
    }
    expect(diagnosticPhase('kernel')).toMatchObject({status:'not_tested'})
    expect(diagnosticPhase('connectivity')).toMatchObject({status:'not_tested'})
    expect(read('src/lib/admin/diagnostics-boundary.server.ts')).toContain('checkAppRole')
  })
  it('does not emit publicly downloadable build source maps', () => {
    expect(read('vite.config.ts')).toContain('sourcemap: false')
  })
})
