import { createServer } from 'node:http'
import { expect, test, type Route } from '@playwright/test'
import { PUBLIC_BACKEND } from '../config/public-backend'

test.describe('home hero typography and primary action contrast', () => {
  // Visual tests must never contact a live backend or follow a remote redirect.
  // The CI server's upstream mock boundary is a separate, required guard.
  test.use({ serviceWorkers: 'block' })
  type GuardState = { denied: string[]; pending: Set<Promise<void>>; draining: boolean }
  const guardByContext = new WeakMap<object, GuardState>()

  test.beforeEach(async ({ context, baseURL }) => {
    if (!baseURL) throw new Error('An isolated loopback browser fixture is required')
    const local = new URL(baseURL)
    if (!['localhost', '127.0.0.1', '[::1]'].includes(local.hostname) ||
        !['http:', 'https:'].includes(local.protocol) || local.username || local.password ||
        (process.env.CI && process.env.E2E_MOCK_SERVER !== '1')) {
      throw new Error('Live/non-mocked browser fixture is forbidden for hero regression')
    }
    const state: GuardState = { denied: [], pending: new Set(), draining: false }
    guardByContext.set(context, state)
    const denied = state.denied
    const handleRoute = async (route: Route): Promise<void> => {
      const request = route.request()
      const requested = new URL(request.url())
      // Guest feature flags are a no-argument read-only RPC, issued as POST by
      // the Supabase client. Fulfill its exact synthetic response in the browser;
      // never pass this request through to the configured backend.
      if (requested.origin === new URL(PUBLIC_BACKEND.url).origin &&
          requested.pathname === '/rest/v1/rpc/public_feature_flags' &&
          !requested.search && !requested.username && !requested.password &&
          request.method() === 'POST' && ['fetch', 'xhr'].includes(request.resourceType())) {
        let body: unknown
        try { body = request.postDataJSON() } catch { /* deny malformed arguments below */ }
        if (body && typeof body === 'object' && !Array.isArray(body) && Object.keys(body).length === 0) {
          await route.fulfill({
            status: 200,
            headers: { 'access-control-allow-origin': local.origin, 'content-type': 'application/json' },
            body: '[]',
          })
          return
        }
      }
      if (requested.origin !== local.origin || requested.username || requested.password) {
        denied.push('external HTTP request')
        await route.abort('blockedbyclient')
        return
      }
      // During test teardown, keep the network boundary installed but stop
      // creating new APIRequestContext responses for late local requests.
      if (state.draining) {
        await route.abort('blockedbyclient')
        return
      }
      // Playwright's default redirect handling could bypass a route check.
      // Fetch only the already-approved loopback request, never follow a redirect.
      const response = await route.fetch({ maxRedirects: 0 })
      try {
        const status = response.status()
        const headers = response.headers()
        if (status >= 300 && status < 400 && headers['location']) {
          denied.push('unexpected redirect')
          await route.abort('blockedbyclient')
          return
        }
        // Copy bytes while the fetched response is alive instead of giving
        // fulfill a context-owned response UID that teardown can dispose.
        const body = await response.body()
        await route.fulfill({ status, headers, body })
      } finally {
        await response.dispose()
      }
    }
    await context.route('**/*', (route) => {
      const pending = handleRoute(route)
      state.pending.add(pending)
      return pending.finally(() => { state.pending.delete(pending) })
    })
    await context.routeWebSocket('**/*', async (socket) => {
      const requested = new URL(socket.url())
      const protocol = local.protocol === 'https:' ? 'wss:' : 'ws:'
      if (requested.host === local.host && requested.protocol === protocol && !requested.username && !requested.password) {
        socket.connectToServer()
        return
      }
      denied.push('external WebSocket request')
      await socket.close({ code: 1008, reason: 'External network blocked in visual test' })
    })
  })

  test.afterEach(async ({ context }) => {
    const state = guardByContext.get(context)
    if (!state) return // A failing beforeEach already reports invalid fixture configuration.
    state.draining = true
    // Keep the route deny boundary active while draining in-flight handlers.
    // Do not dispose the browser/APIRequestContext until their work is settled.
    const failures: unknown[] = []
    while (state.pending.size > 0) {
      for (const result of await Promise.allSettled([...state.pending])) {
        if (result.status === 'rejected') failures.push(result.reason)
      }
    }
    if (failures.length > 0) throw new AggregateError(failures, 'Visual fixture route handler failed')
    expect(state.denied).toEqual([])
    guardByContext.delete(context)
  })
  for (const mode of ['light', 'dark'] as const) {
    test(`Arabic hero keeps readable spacing and CTA contrast in ${mode} mode`, async ({ page }) => {
      await page.addInitScript((theme) => {
        localStorage.setItem('mussly-theme', JSON.stringify({ mode: theme, primary: '#005D4F', secondary: '#0F766E', accent: '#C9A227' }))
      }, mode)
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: mode })
      await page.goto('/')
      await page.evaluate(async (theme) => {
        document.documentElement.classList.toggle('dark', theme === 'dark')
        await document.fonts.ready
      }, mode)

      const title = page.getByRole('heading', { name: 'صحتك تبدأ من المصلي', exact: true })
      await expect(title).toBeVisible()
      const typography = await title.evaluate((h) => {
        const style = getComputedStyle(h)
        const tagline = h.nextElementSibling!
        const range = document.createRange()
        range.selectNodeContents(h)
        const lineRects = Array.from(range.getClientRects()).map((r) => ({ top: r.top, bottom: r.bottom }))
        range.selectNodeContents(tagline)
        const taglineTop = Math.min(...Array.from(range.getClientRects()).map((r) => r.top))
        return {
          lineHeight: parseFloat(style.lineHeight) / parseFloat(style.fontSize),
          font: style.fontFamily,
          fontLoaded: document.fonts.check('700 32px "IBM Plex Sans Arabic"', 'صحتك'),
          taglineGap: taglineTop - Math.max(...lineRects.map((r) => r.bottom)),
          titleWidth: h.getBoundingClientRect().width,
          parentWidth: h.parentElement!.getBoundingClientRect().width,
        }
      })
      expect(typography.font).toContain('IBM Plex Sans Arabic')
      expect(typography.fontLoaded).toBe(true)
      console.log('hero typography', mode, typography)
      expect.soft(typography.lineHeight).toBeGreaterThanOrEqual(1.35)
      expect.soft(typography.taglineGap).toBeGreaterThanOrEqual(4)
      expect(typography.titleWidth).toBeLessThanOrEqual(typography.parentWidth + 1)

      const action = page.getByRole('link', { name: 'تسوّق الآن', exact: true })
      await expect(action).toBeVisible()
      const contrast = await action.evaluate((el) => {
        function luminance(color: string) {
          const rgb = color.match(/[\d.]+/g)?.slice(0, 3).map(Number)
          if (!rgb || rgb.length !== 3) throw new Error(`Unexpected color: ${color}`)
          const [r, g, b] = rgb.map((v) => {
            const s = v / 255
            return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
          })
          return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
        }
        const style = getComputedStyle(el)
        const foreground = luminance(style.color)
        const background = luminance(style.backgroundColor)
        return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)
      })
      console.log('primary action contrast', mode, contrast)
      expect.soft(contrast).toBeGreaterThanOrEqual(4.5)
      const primary = page.getByRole('link', { name: 'تصفّح الأصناف', exact: true })
      await expect(primary).toBeVisible()
      await expect(primary).toHaveCSS('animation-name', 'none')
      await expect(page.locator('.musally-hero-lockup img')).toBeVisible()
      await expect(page.locator('.musally-symbol-mark')).toBeVisible()
      const typographyPair = await page.locator('.musally-symbol-panel').evaluate((panel) => {
        const title = document.getElementById('storefront-hero-title')!
        const caption = panel.querySelector('figcaption')!
        const mark = panel.querySelector('img')!
        const type = (el: Element) => {
          const style = getComputedStyle(el)
          return [style.fontFamily, style.fontSize, style.fontWeight, style.lineHeight]
        }
        const bounds = panel.getBoundingClientRect()
        const inside = (el: Element) => {
          const rect = el.getBoundingClientRect()
          return rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1 && rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1
        }
        return { title: type(title), caption: type(caption), markInside: inside(mark), captionInside: inside(caption) }
      })
      expect(typographyPair.caption).toEqual(typographyPair.title)
      expect(typographyPair.markInside).toBe(true)
      expect(typographyPair.captionInside).toBe(true)
      await expect(page.locator('.musally-hero-motion canvas')).toHaveCount(0)
    })
  }

  for (const width of [320, 375]) {
    test(`logo and caption stay inside the signature art at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/')
      await page.evaluate(() => document.fonts.ready)
      const panel = page.locator('.musally-symbol-panel')
      await expect(panel).toBeVisible()
      const contained = await panel.evaluate((el) => {
        const bounds = el.getBoundingClientRect()
        return Array.from(el.querySelectorAll('img, figcaption')).every((child) => {
          const rect = child.getBoundingClientRect()
          return rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1 && rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1
        })
      })
      expect(contained).toBe(true)
    })
  }

  // Use the existing strict browser guard for the held assistant as well:
  // no service worker bypass, only loopback traffic and the synthetic public flags fixture.
  test('selected backend hydrates and opens the actual assistant', async ({ page, context }) => {
    const errors: string[] = []
    const state = guardByContext.get(context)!
    let chatAttempts = 0
    page.on('pageerror', (error) => errors.push(error.message))
    // Abort and count all attempts to use the held chat route, even loopback
    // requests. No assistant submission is expected merely from opening/closing.
    await page.route((url) => url.pathname === '/api/chat-widget', async (route) => {
      chatAttempts++
      state.denied.push('held chat request')
      await route.abort('blockedbyclient')
    })
    const response = await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true')
    expect(response?.headers()['content-security-policy-report-only']).toContain(PUBLIC_BACKEND.url)
    expect(await page.locator('#muslly-public-backend').evaluate((element) => JSON.parse(element.textContent ?? '{}').url)).toBe(PUBLIC_BACKEND.url)
    await page.getByRole('button', { name: 'افتح المساعد الصحي الذكي' }).click()
    const panel = page.getByRole('dialog', { name: 'مساعد الصيدلية' })
    await expect(panel).toBeVisible()
    await expect(panel.getByText('الرد الآلي متوقف مؤقتًا', { exact: true })).toBeVisible()
    await expect(panel.getByRole('status')).toContainText('هذه ليست خدمة طوارئ')
    await expect(panel.getByRole('link', { name: 'فتح واتساب الصيدلية' })).toHaveAttribute('href', 'https://wa.me/967782878280')
    await expect(panel.locator('input, textarea, form, [contenteditable="true"], button[type="submit"]')).toHaveCount(0)
    await expect(panel.getByRole('button')).toHaveCount(1)
    await expect(panel.getByRole('button', { name: 'إرسال' })).toHaveCount(0)
    await expect(panel.getByRole('button', { name: /إدخال صوتي|ميكروفون/ })).toHaveCount(0)
    await panel.getByRole('button', { name: 'إغلاق' }).click()
    await expect(panel).toBeHidden()
    expect(chatAttempts).toBe(0)
    expect(errors).toEqual([])
  })
})


test('a bound www host redirects to HTTPS canonical with its path and query', async ({ request }) => {
  const response = await request.get('/shop?q=synthetic&page=2', { headers: { Host: 'www.muslly.com' }, maxRedirects: 0 })
  expect(response.status()).toBe(308)
  expect(response.headers().location).toBe('https://muslly.com/shop?q=synthetic&page=2')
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

// Exercise the offline notice in the local fixture without disabling loopback transport.
test('offline status stays visible without covering or blocking the navigation', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
  await page.goto('/')
  await page.locator('html[data-hydrated="true"]').waitFor()
  const banner = page.getByRole('status').filter({ hasText: 'لا يوجد اتصال بالإنترنت' })
  await expect(banner).toBeVisible()
  const mode = page.getByRole('button', { name: 'تبديل الوضع' })
  const buttonBox = await mode.boundingBox()
  const bannerBox = await banner.boundingBox()
  expect(buttonBox).not.toBeNull()
  expect(bannerBox).not.toBeNull()
  expect(bannerBox!.y).toBeGreaterThanOrEqual(buttonBox!.y + buttonBox!.height)
  await mode.click()
  await expect(banner).toBeVisible()
})

test('quick-menu trigger waits for hydration on a freshly navigated tools page', async ({ page, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  let releaseScripts!: () => void
  const scriptsReady = new Promise<void>((resolve) => { releaseScripts = resolve })
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== localOrigin) return route.abort()
    if (route.request().resourceType() === 'script') await scriptsReady
    await route.continue()
  })
  try {
    // Commit the full document but deliberately hold the client modules.
    await page.goto('/tools', { waitUntil: 'commit' })
    const trigger = page.getByRole('button', { name: 'فتح قائمة الخدمات السريعة' })
    await expect(trigger).toBeVisible()
    await expect(page.locator('html')).not.toHaveAttribute('data-hydrated', 'true')
    await expect(trigger).toBeDisabled()
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    releaseScripts()
    await expect(trigger).toBeEnabled()
    await trigger.focus()
    await page.keyboard.press('Enter')
    const request = page.getByRole('group', { name: 'روابط الخدمات السريعة' }).getByRole('link', { name: 'طلب دواء أو استشارة', exact: true })
    await expect(request).toBeVisible()
    await request.click()
    await expect(page).toHaveURL(/\/request$/)
  } finally {
    releaseScripts()
  }
})

