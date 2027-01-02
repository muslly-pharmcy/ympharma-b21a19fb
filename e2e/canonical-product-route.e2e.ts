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

test('search, guest cart, and sitemap use the same canonical catalogue UUID',async({page})=>{
 const id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'
 const canonical='/product/'+id
 await gotoReady(page,'/search?q=Synthetic')
 const card=page.locator('article').filter({hasText:'منتج اختبار اصطناعي'})
 await expect(card.getByRole('link').first()).toHaveAttribute('href',canonical)
 await card.getByRole('link').first().click()
 await expect(page).toHaveURL(new RegExp(canonical+'$'))
 await expect(page.getByRole('heading',{name:'منتج اختبار اصطناعي',exact:true})).toBeVisible()
 await expect(page.getByText('اسأل عن السعر والتوفر',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'أضف لقائمة تأكيد السعر والتوفر'}).click()
 await gotoReady(page,'/cart')
 await expect(page.getByText('منتج اختبار اصطناعي',{exact:true})).toBeVisible()
 const sitemap=await page.request.get('/sitemap.xml')
 expect(sitemap.status()).toBe(200)
 const xml=await sitemap.text()
 expect(xml).toContain('<loc>https://muslly.com'+canonical+'</loc>')
 await gotoReady(page,canonical)
 await expect(page.getByRole('heading',{name:'منتج اختبار اصطناعي',exact:true})).toBeVisible()
})
