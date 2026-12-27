import { test, expect } from '@playwright/test'
import { buildMarketingFixture } from './fixtures/marketing-planner-fixture'

// Component-only SSR/hydration: never navigate to the authenticated or live site.
// Existing CI invokes this inside run-offline-ci.sh's loopback-only namespace.
const fixtureOrigin = 'https://marketing-planner.synthetic.invalid'
let body = ''
let bundle = ''

test.use({ serviceWorkers: 'block' })

test.beforeAll(async () => {
  if (process.env.E2E_MOCK_SERVER !== '1') {
    throw new Error('Marketing browser fixture requires E2E_MOCK_SERVER=1')
  }
  const fixture = await buildMarketingFixture()
  body = fixture.body
  bundle = fixture.bundle
})

test('marketing planner SSR and hydration: 10,000 combinations, bounded pages, no send or external communication', async ({ page, context }, testInfo) => {
  const permitted: string[] = []
  const blocked: string[] = []
  const pageErrors: string[] = []
  const cspViolations: string[] = []
  await context.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin === fixtureOrigin && request.method() === 'GET' && !url.search && !url.hash &&
        (url.pathname === '/' || url.pathname === '/fixture.js')) {
      permitted.push(url.pathname)
      if (url.pathname === '/fixture.js') {
        return route.fulfill({ status: 200, contentType: 'application/javascript', body: bundle })
      }
      return route.fulfill({
        status: 200,
        contentType: 'text/html;charset=utf-8',
        headers: {
          'Content-Security-Policy': "default-src 'none'; script-src 'self'; connect-src 'none'; img-src 'none'; form-action 'none'; base-uri 'none'; worker-src 'none'",
          'Cache-Control': 'no-store',
        },
        body: `<!doctype html><html lang="ar" dir="rtl"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root">${body}</div><script src="/fixture.js"></script></body></html>`,
      })
    }
    // Record method and origin only; don't log possible sensitive parameters.
    blocked.push(request.method() + ' ' + url.origin)
    return route.abort('blockedbyclient')
  })
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error' && /Content Security Policy|violates the following/i.test(message.text())) {
      cspViolations.push('CSP blocked an attempt')
    }
  })
  await page.goto(fixtureOrigin)
  await expect(page.locator('html')).toHaveAttribute('data-fixture-hydrated', 'true')
  await expect(page.getByText('10,000 فكرة مركبة', { exact: true })).toBeVisible()
  await expect(page.getByText('مسودات للمراجعة فقط', { exact: true })).toBeVisible()
  await expect(page.getByRole('textbox')).toHaveCount(12)
  await expect(page.getByRole('button', { name: 'السابقة' })).toBeDisabled()
  await page.getByRole('button', { name: 'التالية' }).click()
  await expect(page.getByRole('status')).toContainText('صفحة 2')
  await page.getByRole('button', { name: 'الموقع والاتجاهات عبر QR' }).click()
  await expect(page.getByRole('status')).toContainText('1 فكرة مطابقة')
  await expect(page.getByRole('textbox')).toHaveCount(1)
  const draft = page.getByRole('textbox')
  await expect(draft).toHaveAttribute('readonly', '')
  await expect(draft).toHaveValue(/صيغة بطاقة QR تعريفية/)
  await expect(page.getByRole('button', { name: 'التالية' })).toBeDisabled()
  await page.getByText('قائمة المراجعة قبل الاستخدام', { exact: true }).click()
  await expect(page.getByText(/لا تضف وعودًا أو خصومات غير مثبتة/)).toBeVisible()
  await page.getByRole('button', { name: 'استفسار واتساب يبدؤه الزائر' }).click()
  await expect(page.getByRole('textbox')).toHaveValue(/يبدؤها الزائر طوعًا/)
  await page.getByRole('button', { name: 'إعادة ضبط الفلاتر' }).click()
  await expect(page.getByRole('textbox')).toHaveCount(12)
  await page.getByRole('combobox', { name: 'الموضوع' }).selectOption('beauty')
  await expect(page.getByRole('status')).toContainText('1,000 فكرة مطابقة')
  await page.getByRole('button', { name: 'الأخيرة' }).click()
  await expect(page.getByRole('status')).toContainText('صفحة 84 من 84')
  await expect(page.getByRole('textbox')).toHaveCount(4)
  await expect(page.getByRole('button', { name: 'التالية' })).toBeDisabled()
  await expect(page.getByRole('button', { name: /إرسال الحملة|نشر الحملة/ })).toHaveCount(0)
  await expect(page.getByText(/68%|12\.5%|تم إرسال الحملة بنجاح/)).toHaveCount(0)
  await expect(page.locator('a[href],form')).toHaveCount(0)
  expect(permitted.sort()).toEqual(['/', '/fixture.js'])
  expect(blocked).toEqual([])
  expect(cspViolations).toEqual([])
  expect(pageErrors).toEqual([])
  console.info(JSON.stringify({ project: testInfo.project.name, viewport: page.viewportSize(), fixtureRequests: permitted, blocked, cspViolations, pageErrors, initialRows: 12, priorityRows: 1, filteredLastPageRows: 4, sends: 0 }))
})
