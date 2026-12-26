import { createServer } from 'node:http'
import { expect, test } from '@playwright/test'
import { PUBLIC_BACKEND } from '../config/public-backend'

test('a bound www host redirects to HTTPS canonical with its path and query', async ({ request }) => {
  const response = await request.get('/shop?q=synthetic&page=2', { headers: { Host: 'www.muslly.com' }, maxRedirects: 0 })
  expect(response.status()).toBe(308)
  expect(response.headers().location).toBe('https://muslly.com/shop?q=synthetic&page=2')
})

test('selected backend hydrates and opens the actual assistant', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const response = await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true')
  expect(response?.headers()['content-security-policy-report-only']).toContain(PUBLIC_BACKEND.url)
  expect(await page.locator('#muslly-public-backend').evaluate((element) => JSON.parse(element.textContent ?? '{}').url)).toBe(PUBLIC_BACKEND.url)
  await page.getByRole('button', { name: 'افتح المساعد الصحي الذكي' }).click()
  await expect(page.getByPlaceholder('اكتب سؤالك أو استخدم الميكروفون…')).toBeVisible()
  expect(errors).toEqual([])
})

test('public catalog opens the selected product', async ({ page }) => {
  await page.goto('/shop?page=1')
  const product = page.getByRole('link', { name: /منتج اختبار اصطناعي/ }).first()
  await expect(product).toBeVisible()
  await product.click()
  await expect(page.getByRole('heading', { name: 'منتج اختبار اصطناعي', exact: true })).toBeVisible()
})

test('health confirms the public backend and the application has an active worker', async ({ page, request }) => {
  const response = await request.get('/api/public/health')
  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual({ status: 'ready' })
  await page.goto('/')
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
})

test('the delivered worker uses the static offline page when navigation loses transport', async ({ page, request }) => {
  const [worker, offline] = await Promise.all([request.get('/sw.js'), request.get('/offline.html')])
  expect(worker.ok()).toBe(true)
  expect(offline.ok()).toBe(true)
  const [workerBody, offlineBody] = await Promise.all([worker.body(), offline.body()])
  let disconnected = 0
  // Browser offline emulation can leave worker-originated traffic online.
  // Use an isolated loopback origin and actually close the navigation socket.
  const server = createServer((req, res) => {
    if (req.url === '/offline-connection-check') {
      disconnected++
      req.socket.destroy()
      return
    }
    if (req.url === '/sw.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(workerBody)
      return
    }
    if (req.url === '/offline.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(offlineBody)
      return
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      .end('<!doctype html><script>navigator.serviceWorker.register("/sw.js")</script>')
  })
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', resolve)
    })
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Offline test server has no port')
    const origin = `http://127.0.0.1:${address.port}`
    await page.goto(origin)
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
    const fallback = await page.goto(`${origin}/offline-connection-check`, { waitUntil: 'domcontentloaded' })
    expect(disconnected).toBeGreaterThan(0)
    expect(fallback?.fromServiceWorker()).toBe(true)
    await expect(page.getByRole('heading', { name: 'أنت غير متصل بالإنترنت' })).toBeVisible()
  } finally {
    server.closeAllConnections()
    await new Promise<void>((resolve) => { server.close(() => resolve()) })
  }
})

test.describe('initial public content', () => {
  test.use({ javaScriptEnabled: false })
  test('hero and purchase link remain visible before JavaScript', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'صيدلية المصلي — دواؤك يصلك بثقة', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'تسوّق الآن', exact: true })).toBeVisible()
  })
})

test('approved storefront identity keeps the public guide and checkout inquiry entry visible on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'صحتك تبدأ من المصلي' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'صحتك تبدأ من المصلي' })).toHaveClass(/musally-hero-signature/)
  const smallBrand = page.locator('.musally-hero-lockup')
  const largeBrand = page.locator('.musally-symbol-panel img')
  await expect(smallBrand.locator('img')).toHaveAttribute('src', /musally-glass-lockup-2026/)
  await expect(smallBrand).toHaveCSS('backdrop-filter', /blur\(12px\)/)
  await expect(largeBrand).toHaveAttribute('src', /musally-brand-symbol-2026/)
  const caption = page.locator('.musally-symbol-panel figcaption')
  const title = page.getByRole('heading', { name: 'صحتك تبدأ من المصلي' })
  await expect(caption).toHaveText('صيدلية المصلي')
  await expect(caption.locator('.musally-symbol-caption-accent')).toHaveText('المصلي')
  const titleTypography = await title.evaluate((el) => {
    const style = getComputedStyle(el)
    return [style.fontFamily, style.fontSize, style.fontWeight, style.lineHeight]
  })
  expect(await caption.evaluate((el) => {
    const style = getComputedStyle(el)
    return [style.fontFamily, style.fontSize, style.fontWeight, style.lineHeight]
  })).toEqual(titleTypography)
  await expect.poll(() => largeBrand.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true)
  const logo = page.getByRole('navigation').first().getByRole('img', { name: 'المصلي للرعاية الصحية' })
  await expect(logo).toBeVisible()
  expect(await logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true)
  await expect(page.getByRole('textbox', { name: 'بحث عن منتج' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'دليل الأدوية', exact: true }).filter({ visible: true }).first()).toHaveAttribute('href', '/ai-chat')
  await expect(page.getByRole('link', { name: 'اسأل الصيدلي', exact: true })).toHaveAttribute('href', '/contact')
  await page.getByRole('button', { name: 'تبديل الوضع' }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(page.getByRole('button', { name: 'افتح المساعد الصحي الذكي' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('the two glass triggers keep their original and distinct menus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const sections = page.getByRole('button', { name: 'أقسام الموقع', exact: true })
  const quick = page.getByRole('button', { name: 'فتح قائمة الخدمات السريعة' })
  await expect(sections).toHaveClass(/musally-glass-menu/)
  await expect(quick).toHaveClass(/musally-glass-menu/)
  await sections.click()
  await expect(page.getByRole('dialog', { name: 'أقسام المصلي' })).toBeVisible()
  await page.getByRole('button', { name: 'إغلاق الأقسام' }).click()
  await expect(page.getByRole('dialog', { name: 'أقسام المصلي' })).toBeHidden()
  await quick.click()
  await expect(page.getByRole('button', { name: 'إغلاق قائمة الخدمات' })).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('button', { name: 'المساعد الذكي', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(quick).toHaveAttribute('aria-expanded', 'false')
})

test('the narrow catalog makes illustrative images visibly distinguishable from product photos', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/shop?page=1')
  const image = page.getByTestId('neutral-product-image').first()
  await expect(image.getByText('صورة توضيحية', { exact: true })).toBeVisible()
  await expect(image.getByText('صورة توضيحية للقسم، ليست صورة المنتج', { exact: true })).toHaveClass(/\bsr-only\b/)
  await expect(image.locator('img')).toHaveAttribute('alt', '')
})

test('right-hand quick menu reaches tools and requests as a guest', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 600 })
  await page.goto('/')
  const open = page.getByRole('button', { name: 'فتح قائمة الخدمات السريعة' })
  const links = page.getByRole('group', { name: 'روابط الخدمات السريعة' })
  const tools = links.getByRole('link', { name: 'الأدوات الطبية', exact: true })
  const request = links.getByRole('link', { name: 'طلب دواء أو استشارة', exact: true })
  await open.click()
  await tools.click()
  await expect(page).toHaveURL(/\/tools$/)
  await open.click()
  await request.click()
  await expect(page).toHaveURL(/\/request$/)
})

test('the administration directory does not expose internal tiles to a guest', async ({ page }) => {
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/auth\?/)
  await expect(page.getByRole('heading', { name: 'دليل أدوات الإدارة' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /مفتش الأدوية/ })).toHaveCount(0)
})

test('a product inquiry opens the pharmacy chat directly and offers direct contact if WhatsApp fails', async ({ page }) => {
  const product = '/product/dddddddd-dddd-4ddd-8ddd-dddddddddddd'
  let opened: URL | undefined
  await page.route('https://wa.me/**', async (route) => {
    opened = new URL(route.request().url())
    await route.fulfill({ status: 200, body: 'Synthetic handoff; no message sent', contentType: 'text/plain' })
  })
  await page.goto(product)
  await page.getByRole('link', { name: /اسأل عن السعر والتوفر.*صنف استفسار اصطناعي/ }).click()
  await expect(page).toHaveURL(/^https:\/\/wa\.me\//)
  expect(opened?.pathname).toBe('/967782878280')
  expect(opened?.searchParams.get('text')).toContain('صنف استفسار اصطناعي')
  await page.goto(product)
  await page.getByRole('link', { name: 'لم يفتح واتساب؟ تواصل بطريقة أخرى' }).click()
  await expect(page).toHaveURL(/\/contact#contact-options$/)
  await expect(page.getByRole('region', { name: 'خيارات التواصل مع الصيدلية' })).toBeVisible()
})


test('slow network preserves the real hero without downloading or probing 3D; a later fast connection may probe', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 850 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    const connection = Object.assign(new EventTarget(), { saveData: false, effectiveType: '2g', downlink: 0.3 })
    Object.defineProperty(navigator, 'connection', { configurable: true, get: () => connection })
    Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, value: 8 })
    Object.defineProperty(navigator, 'deviceMemory', { configurable: true, value: 8 })
    let probes = 0
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind: string, ...args: unknown[]) {
      if (kind === 'webgl' || kind === 'webgl2') { probes++; return null }
      return Reflect.apply(original, this, [kind, ...args])
    } as typeof HTMLCanvasElement.prototype.getContext
    Object.defineProperty(window, '__ambientTest', { value: {
      probes: () => probes,
      upgrade: () => { connection.effectiveType = '4g'; connection.downlink = 10; connection.dispatchEvent(new Event('change')) },
    } })
  })
  const errors: string[] = [], animationRequests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (/AmbientMoleculeField-[^/]+\.js(?:\?|$)/.test(request.url())) animationRequests.push(request.url()) })
  const response = await page.goto('/', { waitUntil: 'load' })
  expect(response?.ok()).toBe(true)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true')
  await expect(page.getByRole('heading', { name: 'صحتك تبدأ من المصلي' })).toBeVisible()
  await expect(page.locator('.musally-hero-motion .gradient-glow')).toBeAttached()
  // Longer than the optional 500ms delay + 1500ms idle timeout, so a
  // mistakenly scheduled slow-network probe cannot slip through.
  await page.waitForTimeout(2200)
  expect(await page.evaluate(() => (window as unknown as {__ambientTest: {probes: () => number}}).__ambientTest.probes())).toBe(0)
  expect(animationRequests).toEqual([])
  await page.evaluate(() => (window as unknown as {__ambientTest: {upgrade: () => void}}).__ambientTest.upgrade())
  await expect.poll(() => page.evaluate(() => (window as unknown as {__ambientTest: {probes: () => number}}).__ambientTest.probes())).toBe(1)
  expect(animationRequests).toEqual([]) // synthetic renderer reports no WebGL2 support
  await expect(page.getByRole('link', { name: 'اسأل الصيدلي', exact: true })).toBeVisible()
  expect(errors).toEqual([])
})


test('the deployed worker caches only explicitly public immutable build assets', async ({ page, request }) => {
  const worker = await request.get('/sw.js')
  expect(worker.ok()).toBe(true)
  const workerBody = await worker.body()
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><rect width="12" height="12" fill="teal"/></svg>'
  const server = createServer((req, res) => {
    if (req.url === '/sw.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(workerBody)
      return
    }
    if (req.url === '/offline.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end('<!doctype html><h1>Offline fixture</h1>')
      return
    }
    if (req.url?.startsWith('/assets/')) {
      if (req.url === '/assets/redirect-AbCd1234.svg') {
        res.writeHead(302, { Location: '/assets/public-AbCd1234.svg', 'Cache-Control': 'no-store' }).end()
        return
      }
      const policy = req.url.includes('private-') ? 'private, no-store' : 'public, max-age=31536000, immutable'
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': policy }).end(svg)
      return
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      .end('<!doctype html><script>navigator.serviceWorker.register("/sw.js")</script>')
  })
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', resolve)
    })
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Cache fixture missing port')
    await page.goto(`http://127.0.0.1:${address.port}`)
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
    const paths = ['/assets/public-AbCd1234.svg', '/assets/private-AbCd1234.svg', '/assets/query-AbCd1234.svg?opaque=fixture', '/assets/redirect-AbCd1234.svg']
    for (const path of paths) {
      expect(await page.evaluate((url) => new Promise<boolean>((resolve) => {
        const img = new Image()
        img.onload = () => resolve(true)
        img.onerror = () => resolve(false)
        img.src = url
      }), path)).toBe(true)
    }
    const keys = () => page.evaluate(async () => {
      const names = await caches.keys()
      const assetNames = names.filter((name) => name.startsWith('muslly-assets-'))
      const requests = await Promise.all(assetNames.map(async (name) => (await caches.open(name)).keys()))
      return requests.flat().map((req) => new URL(req.url).pathname + new URL(req.url).search).sort()
    })
    await expect.poll(keys).toEqual(['/assets/public-AbCd1234.svg'])
  } finally {
    server.closeAllConnections()
    await new Promise<void>((resolve) => { server.close(() => resolve()) })
  }
})

