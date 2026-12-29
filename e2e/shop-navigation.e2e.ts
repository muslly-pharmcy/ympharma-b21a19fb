import { expect, test, type Page } from '@playwright/test'

// UI navigation acceptance against the existing synthetic preview only.
// No WhatsApp click, external navigation, provider traffic or real data.
test.use({ serviceWorkers: 'block' })
test.beforeEach(async ({ context, baseURL }) => {
  const target = new URL(baseURL ?? 'http://invalid.invalid')
  if (process.env.E2E_MOCK_SERVER !== '1' ||
      !['http://localhost:8080', 'http://127.0.0.1:8080'].includes(target.origin) ||
      target.pathname !== '/' || target.search || target.hash || target.username || target.password) {
    throw new Error('Shop navigation E2E requires the isolated loopback mock server')
  }
  await context.route('**/*', async route => {
    if (new URL(route.request().url()).origin === target.origin) await route.continue()
    else await route.abort('blockedbyclient')
  })
  await context.routeWebSocket('**/*', socket =>
    socket.close({ code: 1008, reason: 'Synthetic test network denied' }))
})
const BASE_PRODUCT = 'منتج اختبار اصطناعي'
const NAV_PRODUCT = 'صنف تنقل اصطناعي'
const BARCODE = '9192939495969'
const CATEGORY = '10000000-0000-4000-8000-000000000010'
const INVALID = 'رابط البحث غير صالح'
const STALE = 'هذه الصفحة غير متاحة'

async function gotoShop(page: Page, search: string) {
  const response = await page.goto('/shop' + search, { waitUntil: 'domcontentloaded' })
  expect(response?.status()).toBeLessThan(400)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true')
  await expect(page.getByRole('heading', { name: 'متجر صيدلية المصلي', exact: true })).toBeVisible()
}
const field = (page: Page) => page.getByRole('searchbox', { name: 'ابحث في الكتالوج بالعربية أو الإنجليزية', exact: true })
const product = (page: Page, name: string) => page.getByRole('main').getByRole('heading', { name, exact: true })

test('malformed page links logically reset to the first synthetic page', async ({ page }) => {
  for (const raw of ['0', 'abc', '10001']) {
    await gotoShop(page, '?page=' + raw)
    await expect(product(page, BASE_PRODUCT)).toBeVisible()
    await expect(page.getByRole('heading', { name: STALE, exact: true })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'تعذّر تحميل البيانات', exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'العودة إلى أول صفحة', exact: true })).toHaveCount(0)
  }
})

test('numeric barcode URL and submitted search retain exact digits and return the synthetic barcode fixture', async ({ page }) => {
  await gotoShop(page, '?q=' + BARCODE)
  await expect(field(page)).toHaveValue(BARCODE)
  await expect(product(page, NAV_PRODUCT)).toBeVisible()
  await expect(product(page, BASE_PRODUCT)).toHaveCount(0)
  await gotoShop(page, '')
  await field(page).fill(BARCODE)
  await field(page).press('Enter')
  await expect(product(page, NAV_PRODUCT)).toBeVisible()
  await expect(field(page)).toHaveValue(BARCODE)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true')
  await expect(field(page)).toHaveValue(BARCODE)
  await expect(product(page, NAV_PRODUCT)).toBeVisible()
})

for (const [label, query] of [
  ['malformed category', '?cat=not-a-category'],
  ['overlong search', '?q=' + 'x'.repeat(201)],
] as const) {
  test(label + ' is held with an accessible deliberate filter reset', async ({ page }) => {
    await gotoShop(page, query)
    await expect(page.getByRole('heading', { name: INVALID, exact: true })).toBeVisible()
    await expect(product(page, BASE_PRODUCT)).toHaveCount(0)
    await expect(product(page, NAV_PRODUCT)).toHaveCount(0)
    await expect(field(page)).toHaveAttribute('maxlength', '200')
    const reset = page.getByRole('link', { name: 'مسح الفلاتر', exact: true })
    await expect(reset).toBeVisible()
    await reset.click()
    await expect(product(page, BASE_PRODUCT)).toBeVisible()
    await expect(page.getByRole('heading', { name: INVALID, exact: true })).toHaveCount(0)
    await expect(field(page)).toHaveValue('')
  })
}

test('stale page recovers to first page with the same numeric search and category', async ({ page }) => {
  await gotoShop(page, `?q=${BARCODE}&cat=${CATEGORY}&page=700`)
  await expect(field(page)).toHaveValue(BARCODE)
  await expect(page.getByRole('heading', { name: STALE, exact: true })).toBeVisible()
  await expect(product(page, NAV_PRODUCT)).toHaveCount(0)
  const recover = page.getByRole('link', { name: 'العودة إلى أول صفحة', exact: true })
  await expect(recover).toBeVisible()
  const href = new URL((await recover.getAttribute('href'))!, page.url())
  expect(href.pathname).toBe('/shop')
  expect(href.searchParams.get('cat')).toBe(CATEGORY)
  // TanStack preserves numeric-string identity by JSON-quoting such parameters.
  expect([BARCODE, JSON.stringify(BARCODE)]).toContain(href.searchParams.get('q'))
  expect([null, '1']).toContain(href.searchParams.get('page'))
  await recover.click()
  await expect(product(page, NAV_PRODUCT)).toBeVisible()
  await expect(field(page)).toHaveValue(BARCODE)
  await expect(page.getByRole('heading', { name: STALE, exact: true })).toHaveCount(0)
  const recovered = new URL(page.url())
  expect(recovered.searchParams.get('cat')).toBe(CATEGORY)
  expect([BARCODE, JSON.stringify(BARCODE)]).toContain(recovered.searchParams.get('q'))
  expect([null, '1']).toContain(recovered.searchParams.get('page'))
})
