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

test('strength search sends separate name plus exact strength and preserves decimal',async({page})=>{
 for(const [query,expected] of [['FixtureStrength 50 mg','50'],['FixtureStrength 500mg','500'],['FixtureStrength ٣٫٥ ملغ','3.5']]){
  await gotoReady(page,'/search?q='+encodeURIComponent(query))
  const card=page.locator('article').filter({has:page.getByText('صنف اختبار التركيز '+expected,{exact:true})})
  await expect(card).toHaveCount(1)
  await expect(card).toBeVisible()
  await expect(card.getByText(expected+'mg',{exact:true})).toBeVisible()
  await expect(card.getByText(expected+'mg',{exact:true})).toHaveAttribute('dir','auto')
  await expect(card.getByText('التركيز:',{exact:true})).toBeVisible()
  await expect(card.getByText('الشكل الدوائي:',{exact:true})).toBeVisible()
  const fits=await card.evaluate(el=>{
    const r=el.getBoundingClientRect()
    return r.left>=-1 && r.right<=window.innerWidth+1 && el.scrollWidth<=el.clientWidth+1 &&
      [...el.querySelectorAll('dd')].every(dd=>dd.scrollWidth<=dd.clientWidth+1)
  })
  expect(fits).toBe(true)
  await expect(page.getByText(/النتائج للبحث وليست بدائل علاجية/)).toBeVisible()
  for(const other of ['50','500','3.5'].filter(x=>x!==expected)){
    await expect(page.getByText('صنف اختبار التركيز '+other,{exact:true})).toHaveCount(0)
  }
 }
})
