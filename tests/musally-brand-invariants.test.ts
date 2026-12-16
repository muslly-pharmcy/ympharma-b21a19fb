import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const source = (path: string) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

describe('AMCE10 storefront visual scope', () => {
  it('retains the existing ambient WebGL mount and motion preferences', () => {
    expect(source('src/shared/components/home/GlassHero.tsx')).toContain('<AmbientBackdrop />')
    expect(source('src/shared/components/home/GlassHero.tsx')).toContain('useReducedMotion()')
    expect(source('src/shared/components/AmbientBackdrop.tsx')).toContain('<AmbientMoleculeField />')
  })
  it('uses the existing public routes and keeps the existing assistant launcher', () => {
    const hero = source('src/shared/components/home/GlassHero.tsx')
    expect(hero).toContain('to="/ai-chat"')
    expect(hero).toContain('to="/contact"')
    expect(source('src/layouts/MainLayout.tsx')).toContain('<ChatWidget onClose=')
    expect(source('src/shared/components/Navbar.tsx')).toContain('<SectionsMenu />')
    expect(source('src/pages/Storefront.tsx')).toContain('<PrescriptionUploadModal open')
  })
  it('separates the website logo from the legacy branding asset', () => {
    const branding = source('src/shared/branding.ts')
    expect(branding).toContain('musally-brand-2026.webp')
    expect(branding).toContain("almosly-logo-optimized.webp")
  })
})
