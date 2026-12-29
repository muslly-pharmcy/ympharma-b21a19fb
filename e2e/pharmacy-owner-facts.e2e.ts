import { expect, test, type Locator, type Page } from '@playwright/test'

// Only the fresh loopback mock preview can serve these synthetic acceptance
// tests. Never follow an external link or enable browser/provider traffic.
test.use({ serviceWorkers: 'block' })
test.beforeEach(async ({ context, baseURL }) => {
  const target = new URL(baseURL ?? 'http://invalid.invalid')
  if (
    process.env.E2E_MOCK_SERVER !== '1' ||
    !['http://localhost:8080', 'http://127.0.0.1:8080'].includes(target.origin) ||
    target.pathname !== '/' ||
    target.search ||
    target.hash ||
    target.username ||
    target.password
  ) {
    throw new Error('Owner-facts E2E requires the isolated loopback mock server')
  }
  await context.route('**/*', async (route) => {
    if (new URL(route.request().url()).origin === target.origin) await route.continue()
    else await route.abort('blockedbyclient')
  })
  await context.routeWebSocket('**/*', (socket) =>
    socket.close({ code: 1008, reason: 'Synthetic test network denied' }),
  )
})

const HOURS = 'على مدار 24 ساعة يوميًا'
const LANDLINE = 'tel:+9672358921'
const CUSTOMER_WHATSAPP = ['967782878280', '967773934270'] as const
const REVIEW = 'يحتاج هذا الصنف إلى مراجعة الصيدلي لتأكيد متطلبات الطلب.'
const PRIVACY = 'الاستفسار لا يُنشئ طلبًا. لا ترسل وصفات أو بيانات صحية عبر رابط الاستفسار.'
const CANNOT_CART = 'لا يمكن إضافته إلى السلة مباشرة.'
const FIXTURE_SEARCH = 'syntheticreviewfixture'
const reviewFixtures = [
  { id: '10000000-0000-4000-8000-000000000001', name: 'سيناريو Dove اصطناعي' },
  { id: '10000000-0000-4000-8000-000000000002', name: 'سيناريو Sunsilk اصطناعي' },
  { id: '10000000-0000-4000-8000-000000000003', name: 'سيناريو Minoxidil اصطناعي' },
] as const

async function gotoReady(page: Page, path: string) {
  const response = await page.goto(path, { waitUntil: 'domcontentloaded' })
  expect(response?.status(), `Synthetic document ${path}`).toBeLessThan(400)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true')
}

async function expectPhoneLinks(scope: Locator) {
  const landline = scope.locator(`a[href="${LANDLINE}"]`)
  await expect(landline).toBeVisible()
  await expect(landline).toContainText('الهاتف الأرضي')
  await expect(landline).toContainText('+967 2 358 921')
  for (const number of CUSTOMER_WHATSAPP) {
    await expect(scope.locator(`a[href="https://wa.me/${number}"]`)).toBeVisible()
  }
  await expect(scope.locator('a[href^="https://wa.me/9672358921"]')).toHaveCount(0)
}

async function expectPharmacyEntity(page: Page) {
  // Read actual rendered head JSON-LD, not a source-code string.
  const entities = await page.locator('script[type="application/ld+json"]').evaluateAll((scripts) =>
    scripts.flatMap((script) => {
      const parsed = JSON.parse(script.textContent ?? '{}')
      const nodes = Array.isArray(parsed?.['@graph']) ? parsed['@graph'] : [parsed]
      return nodes.filter((node: { '@id'?: string; '@type'?: string }) =>
        node?.['@id'] === 'https://muslly.com/#organization' && node['@type'] === 'Pharmacy',
      )
    }),
  )
  expect(entities.length).toBeGreaterThan(0)
  for (const entity of entities) {
    expect(entity.telephone).toBe('+967 782 878 280')
    expect(entity.contactPoint).toEqual({
      '@type': 'ContactPoint',
      telephone: '+9672358921',
      contactType: 'customer inquiries',
    })
    expect(entity.openingHoursSpecification).toHaveLength(1)
    const spec = entity.openingHoursSpecification[0]
    expect(spec['@type']).toBe('OpeningHoursSpecification')
    expect(spec.dayOfWeek).toHaveLength(7)
    expect([...spec.dayOfWeek].sort()).toEqual([
      'Friday', 'Monday', 'Saturday', 'Sunday', 'Thursday', 'Tuesday', 'Wednesday',
    ])
    expect(spec.opens).toBe('00:00')
    expect(spec.closes).toBe('23:59')
    // Opening hours describe the pharmacy entity only, never a delivery offer.
    if (entity.makesOffer) {
      expect(entity.makesOffer.openingHoursSpecification).toBeUndefined()
      expect(entity.makesOffer.itemOffered?.openingHoursSpecification).toBeUndefined()
      expect(entity.makesOffer.itemOffered?.hoursAvailable).toBeUndefined()
    }
  }
}

async function expectOwnerHoursMetadata(page: Page) {
  const descriptions = await page.locator('meta[name="description"], meta[property="og:description"]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('content') ?? ''))
  expect(descriptions.some((description) => description.includes(HOURS))).toBe(true)
  for (const description of descriptions) {
    expect(description).not.toMatch(/8:00 صباحاً|11:00 مساءً|4:00 عصراً/)
    expect(description).not.toMatch(/التوصيل\s+(?:متاح\s+)?(?:24 ساعة|على مدار الساعة|24\/7)/)
  }
}

for (const path of ['/contact', '/about', '/delivery/aden'] as const) {
  test(`owner-confirmed 24-hour pharmacy facts render at ${path}`, async ({ page }) => {
    await gotoReady(page, path)
    const main = page.getByRole('main')
    await expect(main.getByText('كل أيام الأسبوع', { exact: true })).toBeVisible()
    await expect(main.getByText(HOURS, { exact: true })).toBeVisible()
    await expect(main).not.toContainText(/8:00 صباحاً|11:00 مساءً|4:00 عصراً/)
    const footer = page.locator('footer')
    await expect(footer.getByText(HOURS, { exact: true })).toBeVisible()
    await expectPhoneLinks(footer)
    await expectPharmacyEntity(page)
    if (path !== '/delivery/aden') await expectOwnerHoursMetadata(page)
    if (path === '/contact') await expectPhoneLinks(main.locator('#contact-options'))
    if (path === '/delivery/aden') {
      // Scope to the detail list rather than the existing top-level main WA CTA.
      await expectPhoneLinks(main.locator('ul').filter({ has: page.locator(`a[href="${LANDLINE}"]`) }))
      await expect(main).toContainText('ولا تعني ساعات الفرع أن خدمة التوصيل متاحة في الوقت نفسه')
      await expect(main).toContainText('حسب المديرية وتوفّر المندوب')
      await expect(main).not.toContainText(/التوصيل\s+(?:متاح\s+)?(?:24 ساعة|على مدار الساعة|24\/7)/)
    }
  })
}

test('home and shop retain owner hours and both customer contact options', async ({ page }) => {
  await gotoReady(page, '/')
  const main = page.getByRole('main')
  const signature = main.getByRole('region', { name: 'صحتك تبدأ من المصلي' })
  await expect(signature.getByRole('link', { name: 'اسأل الصيدلي', exact: true })).toHaveAttribute('href', '/contact')
  const hero = main.locator('section').filter({
    has: page.getByRole('heading', { name: 'صيدلية المصلي — دواؤك يصلك بثقة', exact: true }),
  })
  await expect(hero.getByText(`🕒 ساعات الصيدلية: ${HOURS}`, { exact: true })).toBeVisible()
  await expect(hero.getByText('⚡ التوصيل حسب المنطقة والتوفر', { exact: true })).toBeVisible()
  await expect(hero.getByRole('button', { name: 'مراجعة الوصفة مع الصيدلي', exact: true })).toBeVisible()
  await expect(signature).not.toContainText(/رفع الوصفة الطبية|ارفع وصفتك/)
  await expect(hero).not.toContainText(/رفع الوصفة الطبية|ارفع وصفتك/)
  await expect(page.locator('footer').getByText(HOURS, { exact: true })).toBeVisible()
  await expectPhoneLinks(page.locator('footer'))
  await expectPharmacyEntity(page)
  await expectOwnerHoursMetadata(page)

  await gotoReady(page, '/shop?page=1')
  await expect(page.locator('footer').getByText(HOURS, { exact: true })).toBeVisible()
  await expectPhoneLinks(page.locator('footer'))
  await expectPharmacyEntity(page)
})

async function expectReviewCard(card: Locator, name: string) {
  await expect(card).toBeVisible()
  await expect(card).toContainText(REVIEW)
  await expect(card).toContainText(PRIVACY)
  await expect(card).not.toContainText(/يحتاج وصفة طبية|يتطلب مراجعة وصفة طبية|هذا المنتج يتطلب/)
  await expect(card.getByRole('button', { name: /أضف|إضافة|شراء/ })).toHaveCount(0)
  // Read only. Never open/send a WhatsApp draft.
  for (const number of CUSTOMER_WHATSAPP) {
    const link = card.locator(`a[href^="https://wa.me/${number}?text="]`)
    await expect(link).toBeVisible()
    const url = new URL((await link.getAttribute('href'))!)
    expect(url.searchParams.get('text')).toContain(name)
  }
}

test('neutral review copy remains visible on actual home and shop cards for synthetic cases', async ({ page }) => {
  await gotoReady(page, '/')
  await page.getByRole('textbox', { name: 'بحث عن منتج' }).fill(FIXTURE_SEARCH)
  const home = page.getByRole('main')
  for (const fixture of reviewFixtures) {
    const card = home.locator('article').filter({ has: page.getByRole('heading', { name: fixture.name, exact: true }) })
    await expectReviewCard(card, fixture.name)
  }

  // This exact marker and IDs map only to the synthetic mock rows; default
  // catalog fixtures and all production rows are untouched.
  await gotoReady(page, `/shop?page=1&q=${FIXTURE_SEARCH}`)
  for (const fixture of reviewFixtures) {
    const card = page.getByRole('main').locator('article').filter({
      has: page.getByRole('heading', { name: fixture.name, exact: true }),
    })
    await expectReviewCard(card, fixture.name)
  }
})

test('synthetic restricted details do not offer checkout or public upload; explicit false stays eligible', async ({ page }) => {
  for (const fixture of reviewFixtures) {
    await gotoReady(page, `/product/${fixture.id}`)
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { name: fixture.name, exact: true })).toBeVisible()
    await expect(main).toContainText(REVIEW)
    await expect(main).toContainText(PRIVACY)
    await expect(main).toContainText(CANNOT_CART)
    await expect(main).not.toContainText(/هذا المنتج يتطلب|رفع الوصفة الطبية|ارفع الوصفة/)
    await expect(main.getByRole('button', { name: /أضف لقائمة تأكيد السعر والتوفر|أضف إلى السلة|تابع لمراجعة الطلب/ })).toHaveCount(0)
    // The global assistance widgets also contain WhatsApp links. Verify the
    // product-specific visible inquiry actions, never click/send the drafts.
    const actionNames = [
      `اسأل عن السعر والتوفر: ${fixture.name} عبر واتساب، الرقم الأساسي`,
      `استفسار عن ${fixture.name} عبر واتساب، الرقم الإضافي`,
    ] as const
    for (const [index, number] of CUSTOMER_WHATSAPP.entries()) {
      const inquiry = main.getByRole('link', { name: actionNames[index], exact: true })
      await expect(inquiry).toHaveCount(1)
      await expect(inquiry).toBeVisible()
      const url = new URL((await inquiry.getAttribute('href'))!)
      expect(url.origin).toBe('https://wa.me')
      expect(url.pathname).toBe('/' + number)
      expect(url.searchParams.get('text')).toBe('مرحبًا، أستفسر عن توفر الأصناف التالية:\n- ' + fixture.name)
    }
  }

  // Existing, separately explicit-false synthetic fixture: no mutation is sent.
  await gotoReady(page, '/product/cccccccc-cccc-4ccc-8ccc-cccccccccccc')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'منتج اختبار اصطناعي', exact: true })).toBeVisible()
  await expect(main.getByRole('button', { name: 'أضف لقائمة تأكيد السعر والتوفر', exact: true })).toBeVisible()
  await expect(main.getByText(REVIEW, { exact: false })).toHaveCount(0)
})
