// @vitest-environment jsdom
import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest'
import {render,screen,cleanup,fireEvent,within} from '@testing-library/react'
import {createRootRoute,createMemoryHistory,createRouter,RouterProvider,Outlet} from '@tanstack/react-router'
import {QueryClient,QueryClientProvider} from '@tanstack/react-query'
import {Route} from '@/routes/shop'

const fx=vi.hoisted(()=>({products:vi.fn(),categories:vi.fn()}))
vi.mock('@/lib/catalog.functions',()=>({listProducts:fx.products,listCategories:fx.categories}))
vi.mock('@/components/store/LocalCareStart',()=>({LocalCareStart:()=>null}))
vi.mock('@/components/store/ProductImage',()=>({ProductImage:()=>null}))
vi.mock('@/components/store/ProductInquiryLink',()=>({ProductInquiryLink:()=>null}))
vi.mock('@/components/store/ProductGuideLink',()=>({ProductGuideLink:()=>null}))
const root=createRootRoute({component:Outlet})
const shop=Route.update({id:'/shop',path:'/shop',getParentRoute:()=>root} as never)
const clients:QueryClient[]=[]
function mount(path:string){
 const router=createRouter({routeTree:root.addChildren([shop]),history:createMemoryHistory({initialEntries:[path]})})
 const queryClient=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}})
 clients.push(queryClient)
 render(<QueryClientProvider client={queryClient}><RouterProvider router={router}/></QueryClientProvider>)
 return router
}
beforeEach(()=>{
 vi.clearAllMocks()
 fx.categories.mockResolvedValue([])
 fx.products.mockImplementation(({data})=>Promise.resolve({items:[{id:'test-item',name_ar:'صنف تجريبي',name_en:'TEST ITEM',requires_prescription:false}],total:49,page:data.page??1,pageSize:24}))
})
afterEach(()=>{cleanup(); clients.splice(0).forEach(c=>c.clear())})

describe('shop pagination accessibility and ordinary navigation (synthetic catalog)',()=>{
 it('exposes labelled navigation, live current-page status and the first-page boundary',async()=>{
  mount('/shop')
  await screen.findByText('صنف تجريبي')
  const nav=screen.getByRole('navigation',{name:'صفحات المتجر'})
  const status=within(nav).getByRole('status')
  expect(status.textContent).toBe('صفحة 1 من 3')
  expect(status.getAttribute('aria-live')).toBe('polite')
  expect((within(nav).getByRole('button',{name:'السابق'}) as HTMLButtonElement).disabled).toBe(true)
  expect((within(nav).getByRole('button',{name:'التالي'}) as HTMLButtonElement).disabled).toBe(false)
 })
 it('preserves search when moving between pages and disables next at the last page',async()=>{
  const router=mount('/shop?q=demo&page=2')
  const nav=await screen.findByRole('navigation',{name:'صفحات المتجر'})
  fireEvent.click(within(nav).getByRole('button',{name:'التالي'}))
  await screen.findByText('صفحة 3 من 3')
  expect(router.state.location.search).toMatchObject({q:'demo',page:3})
  expect((within(screen.getByRole('navigation',{name:'صفحات المتجر'})).getByRole('button',{name:'التالي'}) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(within(screen.getByRole('navigation',{name:'صفحات المتجر'})).getByRole('button',{name:'السابق'}))
  await screen.findByText('صفحة 2 من 3')
  expect(router.state.location.search).toMatchObject({q:'demo',page:2})
 })
 it('explicitly styles touch targets, focus and dark-mode foreground/background',async()=>{
  mount('/shop?page=2')
  const nav=await screen.findByRole('navigation',{name:'صفحات المتجر'})
  for(const label of ['السابق','التالي']){
   const b=within(nav).getByRole('button',{name:label})
   expect(b.getAttribute('type')).toBe('button')
   for(const cls of ['min-h-11','min-w-11','focus-visible:outline-2','dark:bg-slate-900','dark:text-slate-100'])expect(b.classList.contains(cls)).toBe(true)
  }
  expect(within(nav).getByRole('status').classList.contains('dark:text-slate-300')).toBe(true)
 })
 it('does not render pagination for a single page',async()=>{
  fx.products.mockResolvedValue({items:[{id:'test-item',name_ar:'صنف تجريبي',requires_prescription:false}],total:1,page:1,pageSize:24})
  mount('/shop')
  await screen.findByText('صنف تجريبي')
  expect(screen.queryByRole('navigation',{name:'صفحات المتجر'})).toBeNull()
 })
})
