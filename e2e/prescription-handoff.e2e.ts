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

test('public prescription entry offers a private handoff without accepting a file or identity',async({page})=>{
  await gotoReady(page,'/')
  await page.getByRole('button',{name:'مراجعة الوصفة مع الصيدلي',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'مراجعة الوصفة الطبية'})
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('input,textarea,form,img')).toHaveCount(0)
  await expect(dialog.getByText(/رفع الوصفات والتحاليل من المتجر غير متاحين/)).toBeVisible()
  await expect(dialog.getByRole('link',{name:'طرق التواصل مع الصيدلية'})).toHaveAttribute('href','/contact#contact-options')
  await dialog.getByRole('button',{name:'إغلاق'}).click()
  await expect(dialog).toHaveCount(0)
})
