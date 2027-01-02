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

test('physical pharmacy hours and separate owner-confirmed landline are displayed without changing WhatsApp',async({page})=>{
 await gotoReady(page,'/contact')
 await expect(page.getByText('على مدار 24 ساعة يوميًا',{exact:true}).first()).toBeVisible()
 await expect(page.getByRole('link',{name:/الهاتف الأرضي/}).first()).toHaveAttribute('href','tel:+9672358921')
 await expect(page.getByRole('link',{name:/واتساب — الرقم الأول/}).first()).toHaveAttribute('href','https://wa.me/967782878280')
 await expect(page.getByRole('link',{name:/واتساب — الرقم الثاني/}).first()).toHaveAttribute('href','https://wa.me/967773934270')
})
