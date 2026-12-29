// @vitest-environment jsdom
import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest'
import {render,screen,cleanup,fireEvent} from '@testing-library/react'
import {createRootRoute,createMemoryHistory,createRouter,RouterProvider,Outlet} from '@tanstack/react-router'
import {QueryClient,QueryClientProvider} from '@tanstack/react-query'
import {Route} from '@/routes/shop'

const fx=vi.hoisted(()=>({
  products:vi.fn(),categories:vi.fn(),
}))
vi.mock('@/lib/catalog.functions',()=>({listProducts:fx.products,listCategories:fx.categories}))
vi.mock('@/components/store/LocalCareStart',()=>({LocalCareStart:()=>null}))
vi.mock('@/components/store/ProductImage',()=>({ProductImage:()=>null}))
vi.mock('@/components/store/ProductInquiryLink',()=>({ProductInquiryLink:()=>null}))
vi.mock('@/components/store/ProductGuideLink',()=>({ProductGuideLink:()=>null}))
const root=createRootRoute({component:Outlet})
const shop=Route.update({id:'/shop',path:'/shop',getParentRoute:()=>root} as never)
function mount(path:string){
 const router=createRouter({routeTree:root.addChildren([shop]),history:createMemoryHistory({initialEntries:[path]})})
 const queryClient=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}})
 render(<QueryClientProvider client={queryClient}><RouterProvider router={router}/></QueryClientProvider>)
 return {router,queryClient}
}
const empty={items:[],total:0,page:1,pageSize:24}
beforeEach(()=>{vi.clearAllMocks();fx.products.mockResolvedValue(empty);fx.categories.mockResolvedValue([])})
afterEach(cleanup)

describe('actual shop route navigation recovery using synthetic public catalog only',()=>{
 it.each(['/shop?page=0','/shop?page=abc','/shop?page=10001'])('recovers malformed pagination %s without a failed route',async path=>{
  mount(path)
  await screen.findByText('لا توجد منتجات حالياً')
  expect(fx.products).toHaveBeenCalled()
  expect(fx.products.mock.calls.every(([v])=>v.data.page===undefined||v.data.page===1)).toBe(true)
 })
 it('normalizes a numeric barcode decoded by router while preserving identity text',async()=>{
  mount('/shop?q=1234567890123')
  await screen.findByText('لا توجد نتائج مطابقة')
  expect(fx.products).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({search:'1234567890123'})}))
 })
 it('malformed category is not silently turned into unrelated search matches',async()=>{
  mount('/shop?cat=not-a-category')
  await screen.findByText('رابط البحث غير صالح')
  expect(fx.products).not.toHaveBeenCalled()
  expect(screen.getByText('مسح الفلاتر')).toBeTruthy()
 })
 it('overlong pasted URL is held before the catalog call',async()=>{
  mount('/shop?q='+ 'x'.repeat(201))
  await screen.findByText('رابط البحث غير صالح')
  expect(fx.products).not.toHaveBeenCalled()
  expect(screen.getByRole('searchbox').getAttribute('maxlength')).toBe('200')
 })
 it('direct stale page retains search on first-page recovery instead of perpetual retry',async()=>{
  fx.products.mockImplementation(({data})=>Promise.resolve(data.page===700?{...empty,page:700,unavailable:true}:empty))
  const {router}=mount('/shop?q=aspirin&page=700')
  const recovery=await screen.findByRole('link',{name:'العودة إلى أول صفحة'})
  fireEvent.click(recovery)
  await screen.findByText('لا توجد نتائج مطابقة')
  expect(router.state.location.search).toMatchObject({q:'aspirin'})
  expect(fx.products.mock.calls.some(([v])=>v.data.search==='aspirin'&&(!v.data.page||v.data.page===1))).toBe(true)
 })
})
