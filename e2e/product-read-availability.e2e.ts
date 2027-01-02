import { expect, test, type Page } from '@playwright/test'

// A synthetic clinical suite may never be pointed at production. Prevent
// browser egress as well as server-side egress in the preloaded MSW fixture.
test.use({ serviceWorkers: 'block' })
test.beforeEach(async ({ context, baseURL }) => {
  const target = new URL(baseURL ?? 'http://invalid.invalid')
  if (process.env.E2E_MOCK_SERVER !== '1' ||
      !['http://localhost:8080', 'http://127.0.0.1:8080'].includes(target.origin)) {
    throw new Error('Clinical E2E requires the isolated loopback mock server')
  }
  await context.route('**/*', async (route) => {
    const request = new URL(route.request().url())
    if (request.origin === target.origin) await route.continue()
    else await route.abort('blockedbyclient')
  })
  await context.routeWebSocket('**/*', (socket) => socket.close({ code: 1008, reason: 'Synthetic test network denied' }))
})

async function gotoReady(page: Page, path: string) {
  await page.goto(path)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true')
}

test('product source failure displays retry instead of not-found', async ({ page }) => {
  await gotoReady(page, '/product/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')
  const retry=page.getByRole('button',{name:'إعادة المحاولة',exact:true})
  await expect(page.getByRole('heading',{name:'تعذّر تحميل بيانات الصنف مؤقتًا'})).toBeVisible()
  await expect(page.getByText('المنتج غير موجود.',{exact:false})).toHaveCount(0)
  await expect(page.getByText('synthetic catalogue outage')).toHaveCount(0)
  await retry.click()
  await expect(page.getByRole('heading',{name:'تعذّر تحميل بيانات الصنف مؤقتًا'})).toBeVisible()
  await page.getByRole('link',{name:'العودة للمتجر',exact:true}).click()
  await expect(page).toHaveURL(/\/shop/)
  await page.getByRole('link',{name:'دليل الصنف: منتج اختبار اصطناعي'}).click()
  await expect(page.getByRole('heading',{name:'منتج اختبار اصطناعي',exact:true})).toBeVisible()
})
test('confirmed missing product still shows missing state', async ({page})=>{
  await gotoReady(page,'/product/ffffffff-ffff-4fff-8fff-ffffffffffff')
  await expect(page.getByText('المنتج غير موجود.',{exact:false})).toBeVisible()
  await expect(page.getByRole('button',{name:'إعادة المحاولة',exact:true})).toHaveCount(0)
})
