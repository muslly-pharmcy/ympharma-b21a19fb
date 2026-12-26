import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { PUBLIC_SECTION_GROUPS, PUBLIC_SECTION_TILES } from '../src/lib/public-sections'
import { resolveInstallMode } from '../src/lib/pwa/install'
import { bottomNavItems } from '../src/shared/components/BottomNav'
import { PHARMACY } from '../src/shared/branding'

const read = (path: string) => readFileSync(path, 'utf8')
const items = [...PUBLIC_SECTION_TILES, ...PUBLIC_SECTION_GROUPS.flatMap((g) => g.items)]
const routes = items.flatMap((i) => (i.kind === 'route' ? [i.to] : []))
const PRIVATE = /^\/(auth|checkout|orders|patient-profile|admin|control-tower|store|catalog|medical-directory|mission-control)/

const routeFile = (to: string) => {
  if (to === '/') return 'src/routes/index.tsx'
  const base = 'src/routes/' + to.slice(1).replaceAll('/', '.')
  return existsSync(base + '.index.tsx') ? base + '.index.tsx' : base + '.tsx'
}

describe('guest sections menu', () => {
  it('lists each destination once', () => {
    const keys = items.map((i) => (i.kind === 'route' ? i.to : i.href))
    expect(new Set(keys).size).toBe(keys.length)
    expect(new Set(items.map((i) => i.ar)).size).toBe(items.length)
    expect(new Set(items.map((i) => i.en)).size).toBe(items.length)
    expect(items).toHaveLength(20)
    expect(PUBLIC_SECTION_TILES.length).toBeGreaterThanOrEqual(4)
    expect(PUBLIC_SECTION_TILES.length).toBeLessThanOrEqual(6)
  })
  it('links only to existing public routes, never private ones', () => {
    for (const to of routes) {
      expect(PRIVATE.test(to), to).toBe(false)
      const file = routeFile(to)
      expect(existsSync(file), file).toBe(true)
      expect(existsSync('src/routes/_authenticated/' + file.slice('src/routes/'.length)), to).toBe(false)
      expect(read(file), file).not.toMatch(/redirect\(\{\s*to:\s*'\/auth'/)
    }
  })
  it('covers the core guest sections', () => {
    for (const to of ['/', '/shop', '/women-care', '/cart', '/request', '/delivery/aden', '/contact', '/tools', '/guides'])
      expect(routes).toContain(to)
  })
  it('opens a generic WhatsApp draft on the published number with no personal data', () => {
    const wa = items.filter((i) => i.kind === 'external')
    expect(wa).toHaveLength(2)
    expect(wa.map((item) => new URL(item.href).pathname)).toEqual(['/967782878280', '/967773934270'])
    expect(wa[0]!.href.startsWith(PHARMACY.whatsappUrl + '?text=')).toBe(true)
    for (const item of wa) {
      expect(new URL(item.href).searchParams.get('text')).toBe('مرحبًا، لدي استفسار عن توفر صنف.')
    }
  })
})

describe('guest header and navigation', () => {
  const navbar = read('src/shared/components/Navbar.tsx')
  const menu = read('src/shared/components/SectionsMenu.tsx')
  it('shows the sections button instead of a sign-in button', () => {
    expect(navbar).toContain('<SectionsMenu />')
    expect(navbar).not.toContain('تسجيل الدخول')
    expect(navbar).not.toMatch(/to="\/auth"/)
    expect(navbar).not.toContain('LogIn')
  })
  it('keeps account and staff links behind the signed-in check', () => {
    for (const path of ['/medical-directory', '/catalog'])
      expect(navbar).toMatch(new RegExp('isAuthenticated && \\(\\s*<Link\\s+to="' + path + '"'))
    expect(read('src/shared/components/Footer.tsx')).toMatch(/isAuthenticated && <li><Link to="\/medical-directory"/)
  })
  it('is a labelled dialog with an accessible trigger', () => {
    expect(menu).toContain("from '@radix-ui/react-dialog'")
    expect(menu).toContain("trigger: 'أقسام الموقع'")
    expect(menu).toContain("title: 'أقسام المصلي'")
    expect(menu).toMatch(/<Dialog\.Title[^>]*>\s*\{t\.title\}/)
    expect(menu).toContain('aria-label={t.trigger}')
    expect(menu).toContain('<Dialog.Description')
    expect(menu).toMatch(/h-11 w-11[^"]*rounded-full/)
    expect(menu).not.toMatch(/\/auth|\/checkout|\/orders/)
  })
  it('shows one language per item and stays a compact, motion-safe panel', () => {
    expect(menu).toContain('{item[lang]}')
    expect(menu).toContain('{group[lang]}')
    expect(menu).not.toMatch(/item\.(ar|en)\b/)
    expect(menu).toContain('max-h-[78dvh]')
    expect(menu).toContain('sm:w-[25.5rem]')
    expect(menu).toContain('motion-safe:animate-')
    expect(menu).toContain('env(safe-area-inset-bottom)')
  })
  it('renders the browser-dependent bottom bar only after hydration', () => {
    const root = read('src/routes/__root.tsx')
    expect(root).toMatch(/<ClientOnly>\s*<BottomNav \/>\s*<\/ClientOnly>/)
  })
  it('gives guests no account tab in the bottom bar', () => {
    const guest = bottomNavItems(false).map((i) => i.to as string)
    expect(guest).not.toContain('/patient-profile')
    expect(guest.some((to) => PRIVATE.test(to))).toBe(false)
    expect(bottomNavItems(true).map((i) => i.to as string)).toContain('/patient-profile')
  })
})

describe('install option', () => {
  const env = { standalone: false, hasPrompt: false, userAgent: '', maxTouchPoints: 0 }
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
  it('offers nothing when already installed', () => {
    expect(resolveInstallMode({ ...env, standalone: true, hasPrompt: true, userAgent: iphone })).toBe('installed')
  })
  it('uses the browser prompt only when the browser provided one', () => {
    expect(resolveInstallMode({ ...env, hasPrompt: true })).toBe('prompt')
    expect(resolveInstallMode({ ...env, userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36' })).toBe('none')
  })
  it('shows Add to Home Screen steps on iPhone and iPad Safari only', () => {
    expect(resolveInstallMode({ ...env, userAgent: iphone })).toBe('ios')
    expect(resolveInstallMode({ ...env, maxTouchPoints: 5, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15' })).toBe('ios')
    expect(resolveInstallMode({ ...env, userAgent: iphone.replace('Version/17.5', 'CriOS/130.0') })).toBe('none')
    expect(resolveInstallMode({ ...env, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15' })).toBe('none')
  })
  it('never claims success itself', () => {
    const src = read('src/lib/pwa/install.ts') + read('src/shared/components/SectionsMenu.tsx')
    expect(src).not.toMatch(/تم التثبيت|تم تثبيت|installed successfully/)
  })
})

describe('offline cache privacy', () => {
  type Handler = (event: { request: unknown; respondWith: (r: unknown) => void; waitUntil: (p: unknown) => void }) => void
  function loadWorker() {
    const listeners: Record<string, Handler> = {}
    const puts: string[] = []
    const cache = {
      match: async () => undefined,
      put: async (req: { url: string }) => void puts.push(req.url),
      keys: async () => [],
      add: async () => {},
      delete: async () => true,
    }
    const self = {
      location: { origin: 'https://muslly.com' },
      addEventListener: (type: string, fn: Handler) => void (listeners[type] = fn),
    }
    const caches = { open: async () => cache, match: async () => undefined, keys: async () => [] }
    const fetchStub = async (req: { url: string }) => {
      const response = new Response('synthetic build asset', {
        headers: { 'content-type': 'application/javascript', 'cache-control': 'public, max-age=31536000, immutable' },
      })
      Object.defineProperties(response, { type: { value: 'basic' }, url: { value: req.url } })
      return response
    }
    new Function('self', 'caches', 'fetch', read('public/sw.js'))(self, caches, fetchStub)
    return async (path: string, mode: string, destination: string, method = 'GET') => {
      let responded = false
      const pending: unknown[] = []
      listeners['fetch']!({
        request: { url: 'https://muslly.com' + path, method, mode, destination, headers: new Headers(), cache: 'default' },
        respondWith: (r) => { responded = true; pending.push(r) },
        waitUntil: (p) => pending.push(p),
      })
      await Promise.all(pending)
      await new Promise((r) => setTimeout(r, 0))
      return { responded, cached: puts.includes('https://muslly.com' + path) }
    }
  }
  it('stores only hash-named build assets, never pages, APIs or account data', async () => {
    const hit = loadWorker()
    expect((await hit('/assets/app-AbC123xyZ9.js', 'no-cors', 'script')).cached).toBe(true)
    for (const [path, mode, dest] of [
      ['/orders', 'navigate', 'document'],
      ['/patient-profile', 'navigate', 'document'],
      ['/cart', 'navigate', 'document'],
      ['/api/public/erp/v1/snapshot', 'cors', ''],
      ['/_serverFn/abc', 'cors', ''],
      ['/assets/data-AbC123xyZ9.json', 'cors', ''],
    ] as const)
      expect((await hit(path, mode, dest)).cached, path).toBe(false)
    expect((await hit('/_serverFn/abc', 'cors', '', 'POST')).responded).toBe(false)
  })
  it('makes no offline promise about orders or WhatsApp', () => {
    const page = read('src/routes/offline.tsx')
    expect(page).not.toMatch(/to="\/(orders|store|cart|checkout)"/)
    expect(page).not.toContain('آخر بيانات محفوظة')
    expect(read('public/offline.html')).toContain('لا يمكن تأكيد الطلبات')
  })
  it('keeps the app identity and the preview guard', () => {
    const m = JSON.parse(read('public/manifest.webmanifest')) as Record<string, unknown>
    expect([m['id'], m['start_url'], m['scope'], m['display']]).toEqual(['/', '/', '/', 'standalone'])
    expect(read('src/lib/pwa/register.ts')).toContain("host.startsWith('id-preview--')")
  })
})

describe('Arabic typography', () => {
  const css = read('src/index.css')
  const dir = 'src/assets/fonts/ibm-plex-sans-arabic/'
  it('self-hosts IBM Plex Sans Arabic in four weights with swap and an Arabic-only range', () => {
    const faces = css.match(/@font-face \{[^}]+\}/g) ?? []
    expect(faces).toHaveLength(4)
    for (const [weight, name] of [[400, 'Regular'], [500, 'Medium'], [600, 'SemiBold'], [700, 'Bold']] as const) {
      const face = faces.find((f) => f.includes('font-weight: ' + weight))
      expect(face, name).toContain('IBMPlexSansArabic-' + name + '.woff2')
      expect(face).toContain('font-display: swap')
      expect(face).toContain('unicode-range: U+0600-06FF')
      expect(existsSync(dir + 'IBMPlexSansArabic-' + name + '.woff2')).toBe(true)
    }
  })
  it('is the first site-wide sans font, with Arabic and system fallbacks', () => {
    expect(css).toMatch(/--font-sans: "IBM Plex Sans Arabic", ui-sans-serif, system-ui, "Noto Sans Arabic", sans-serif/)
    expect(css).not.toMatch(/--font-mono/)
  })
  it('keeps the licence and source in the repository and loads no remote font', () => {
    expect(read(dir + 'LICENSE.txt')).toContain('SIL Open Font License')
    expect(read(dir + 'README.md')).toContain('https://github.com/IBM/plex')
    expect(css + read('src/routes/__root.tsx')).not.toMatch(/fonts\.googleapis|fonts\.gstatic|@import url/)
  })
})
