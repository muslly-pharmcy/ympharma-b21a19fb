import { expect, test, type Page } from '@playwright/test'

// Synthetic guest checks only: no sign-in, no form submission, WhatsApp is never opened.
const PRIVATE = /\/(auth|checkout|orders|patient-profile|admin|control-tower)(\/|\?|$)/

async function openMenu(page: Page, en = false) {
  const triggerName = en ? 'Site sections' : 'أقسام الموقع'
  const dialogName = en ? 'Almosly sections' : 'أقسام المصلي'
  // Located by attribute: while the dialog is open the page behind it is hidden from the accessibility tree.
  const trigger = page.locator(`button[aria-label="${triggerName}"]`)
  await expect(page.getByRole('button', { name: triggerName, exact: true })).toBeVisible()
  const box = await trigger.boundingBox()
  expect(box?.width).toBeGreaterThanOrEqual(44)
  expect(box?.height).toBeGreaterThanOrEqual(44)
  const dialog = page.getByRole('dialog', { name: dialogName })
  await expect(async () => {
    if (!(await dialog.isVisible())) await trigger.click()
    await expect(dialog).toBeVisible({ timeout: 1500 })
  }).toPass()
  return { trigger, dialog }
}

for (const viewport of [
  { name: 'desktop', width: 1280, height: 900 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'small phone', width: 320, height: 568 },
]) {
  test.describe(`guest sections menu (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })

    test('replaces sign-in, is a labelled dialog and restores focus', async ({ page }) => {
      await page.goto('/')
      const header = page.locator('nav').first()
      await expect(header.getByRole('link', { name: /تسجيل الدخول/ })).toHaveCount(0)
      await expect(header.locator('a[href^="/auth"]')).toHaveCount(0)
      const { trigger, dialog } = await openMenu(page)
      await expect(dialog.getByRole('heading', { name: 'أقسام المصلي', exact: true })).toBeVisible()
      await expect(dialog).toHaveAttribute('dir', 'rtl')
      // The panel fades in over 150ms; measure once it has settled.
      await expect.poll(async () => dialog.evaluate((n) => n.getAnimations().length)).toBe(0)
      const panel = await dialog.boundingBox()
      expect(panel).not.toBeNull()
      if (viewport.width >= 640) {
        expect(panel!.width).toBeGreaterThanOrEqual(380)
        expect(panel!.width).toBeLessThanOrEqual(430)
        // RTL header: the trigger and the panel both sit at the left (inline end).
        expect(panel!.x).toBeLessThan(40)
      } else {
        expect(panel!.height).toBeLessThanOrEqual(viewport.height * 0.8 + 1)
        expect(Math.round(panel!.y + panel!.height)).toBe(viewport.height)
        expect(panel!.x).toBeGreaterThanOrEqual(0)
        expect(panel!.x + panel!.width).toBeLessThanOrEqual(viewport.width)
      }
      // One language per item: no Latin letters in Arabic section labels.
      for (const text of await dialog.locator('nav ul a').allInnerTexts()) expect(text, text).not.toMatch(/[A-Za-z]/)
      await expect(dialog.locator('nav ul a')).toHaveCount(19)
      for (const href of await dialog.locator('a').evaluateAll((els) => els.map((a) => a.getAttribute('href') ?? '')))
        expect(href, href).not.toMatch(PRIVATE)
      const wa = dialog.getByRole('link', { name: 'واتساب', exact: true })
      await expect(wa).toHaveAttribute('href', /^https:\/\/wa\.me\/967782878280\?text=/)
      await expect(dialog.getByRole('button', { name: 'ثبّت التطبيق' })).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      await page.keyboard.press('Escape')
      await expect(dialog).toBeHidden()
      await expect(trigger).toBeFocused()
    })

    test('every section opens for a guest without a sign-in redirect', async ({ page }) => {
      test.setTimeout(180_000)
      await page.goto('/')
      const { dialog } = await openMenu(page)
      const hrefs = await dialog.locator('a[href^="/"]').evaluateAll((els) => els.map((a) => a.getAttribute('href') ?? ''))
      expect(hrefs.length).toBeGreaterThanOrEqual(15)
      for (const href of hrefs) {
        const response = await page.goto(href)
        expect(response?.status(), href).toBeLessThan(400)
        expect(new URL(page.url()).pathname, href).not.toMatch(PRIVATE)
      }
    })

    test('offers install only from a real browser prompt', async ({ page }) => {
      await page.goto('/')
      const { dialog } = await openMenu(page)
      await page.evaluate(() => {
        const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
          prompt: () => {
            ;(window as unknown as { __prompted: boolean }).__prompted = true
            return Promise.resolve()
          },
        })
        window.dispatchEvent(event)
      })
      const install = dialog.getByRole('button', { name: 'ثبّت التطبيق' })
      await install.click()
      expect(await page.evaluate(() => (window as unknown as { __prompted?: boolean }).__prompted)).toBe(true)
      await expect(install).toHaveCount(0)
      await expect(page.getByText(/تم التثبيت|تم تثبيت/)).toHaveCount(0)
    })
  })
}

test.describe('locale and typography', () => {
  test('English page gets an English left-to-right menu', async ({ page }) => {
    await page.goto('/women-care?lang=en')
    const { dialog } = await openMenu(page, true)
    await expect(dialog).toHaveAttribute('dir', 'ltr')
    await expect(dialog.getByRole('link', { name: 'Store', exact: true })).toBeVisible()
    for (const text of await dialog.locator('nav ul a').allInnerTexts()) expect(text, text).not.toMatch(/[\u0600-\u06FF]/)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  })

  test('Arabic text renders in the self-hosted IBM Plex Sans Arabic', async ({ page }) => {
    const fontHosts = new Set<string>()
    page.on('request', (r) => {
      if (r.resourceType() === 'font') fontHosts.add(new URL(r.url()).host)
    })
    await page.goto('/')
    const { dialog } = await openMenu(page)
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready
      return [...document.fonts].filter((f) => f.family.includes('IBM Plex Sans Arabic') && f.status === 'loaded').length
    })
    expect(loaded).toBeGreaterThan(0)
    for (const el of [page.locator('body'), dialog.getByRole('heading', { name: 'أقسام المصلي' }), dialog.locator('nav ul a').first()])
      expect(await el.evaluate((n) => getComputedStyle(n).fontFamily)).toMatch(/^"?IBM Plex Sans Arabic/)
    expect([...fontHosts].every((h) => h === new URL(page.url()).host), [...fontHosts].join()).toBe(true)
  })
})

test.describe('guest sections menu (iPhone Safari user agent, emulated)', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  })
  test('shows Add to Home Screen steps instead of a prompt', async ({ page }) => {
    await page.goto('/')
    const { dialog } = await openMenu(page)
    await dialog.getByRole('button', { name: 'ثبّت التطبيق' }).click()
    await expect(dialog.getByText('إضافة إلى الشاشة الرئيسية')).toBeVisible()
  })
})
