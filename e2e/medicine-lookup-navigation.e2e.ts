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

test('medicine lookup is labelled as search and keeps pharmacist contact distinct',async({page})=>{
  await gotoReady(page,'/ai-chat')
  await expect(page.getByRole('heading',{name:'البحث عن دواء في المصلي'})).toBeVisible()
  await expect(page.getByText(/هذه الصفحة للبحث وليست محادثة آلية/)).toBeVisible()
  await expect(page.getByRole('link',{name:'دليل الدواء اليمني',exact:true}).last()).toHaveAttribute('href','https://guide.muslly.com/')
  await expect(page.getByRole('link',{name:'اسأل الصيدلي عن الجرعة أو التداخلات'})).toHaveAttribute('href','/contact')
  await expect(page.getByRole('button',{name:'ابحث عن الصنف'})).toBeDisabled()
  await page.getByLabel('اسم الدواء أو المادة الفعالة').fill('synthetic medicine')
  await page.getByRole('button',{name:'ابحث عن الصنف'}).click()
  await expect(page).toHaveURL(/\/search\?/)
})
test('shop links truthfully distinguish medicine lookup and pharmacist contact',async({page})=>{
  await gotoReady(page,'/shop?page=1')
  await expect(page.getByRole('link',{name:'البحث عن دواء',exact:true}).last()).toHaveAttribute('href','/ai-chat')
  await expect(page.getByRole('link',{name:'تواصل مع الصيدلي',exact:true}).first()).toHaveAttribute('href','/contact')
  await expect(page.getByRole('link',{name:'دليل الأدوية المراجع',exact:true})).toHaveCount(0)
})
