// @vitest-environment jsdom
import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest'
import {render,screen,cleanup,act,waitFor} from '@testing-library/react'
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

describe('truthful storefront result summary (synthetic catalog)',()=>{
 it('announces a filtered result count and never promises delivery',async()=>{
  mount('/shop?q=demo')
  await screen.findByText('صنف تجريبي')
  expect(screen.getByRole('status',{name:'ملخص نتائج المتجر'}).textContent).toBe(`${(49).toLocaleString('ar-EG')} نتيجة مطابقة`)
 })
 it('announces category results as matching results',async()=>{
  mount('/shop?cat=12345678-1234-1234-1234-123456789abc')
  await screen.findByText('صنف تجريبي')
  expect(screen.getByRole('status',{name:'ملخص نتائج المتجر'}).textContent).toBe(`${(49).toLocaleString('ar-EG')} نتيجة مطابقة`)
 })
 it('retains catalog total without a filter',async()=>{
  mount('/shop')
  await screen.findByText('صنف تجريبي')
  expect(screen.getByRole('status',{name:'ملخص نتائج المتجر'}).textContent).toBe(`${(49).toLocaleString('ar-EG')} منتج في الكتالوج`)
 })
 it('reports an unfiltered empty catalog distinctly',async()=>{
  fx.products.mockResolvedValue({items:[],total:0,page:1,pageSize:24})
  mount('/shop?q=%20%20')
  await screen.findByText('لا توجد منتجات حالياً')
  expect(screen.getByRole('status',{name:'ملخص نتائج المتجر'}).textContent).toBe('الكتالوج فارغ حالياً')
 })
 it('reports an invalid direct link without loading unrelated products',async()=>{
  mount('/shop?cat=not-valid')
  await screen.findByText('رابط البحث غير صالح')
  expect(screen.getByRole('status',{name:'ملخص نتائج المتجر'}).textContent).toBe('تعذّر عرض نتائج هذا الرابط')
  expect(fx.products).not.toHaveBeenCalled()
 })
 it('announces loading then error during an empty-catalog refetch',async()=>{
  fx.products.mockResolvedValue({items:[],total:0,page:1,pageSize:24})
  mount('/shop')
  await screen.findByText('لا توجد منتجات حالياً')
  let fail:(reason:Error)=>void=()=>{throw Error('refetch not started')}
  fx.products.mockImplementation(()=>new Promise((_resolve,reject)=>{fail=reject}))
  act(()=>{void clients[0].invalidateQueries({queryKey:['storefront','products']})})
  await waitFor(()=>expect(screen.getByRole('status',{name:'ملخص نتائج المتجر'}).textContent).toBe('جارٍ تحميل نتائج المتجر…'))
  act(()=>fail(new Error('synthetic failure')))
  await waitFor(()=>expect(screen.getByRole('status',{name:'ملخص نتائج المتجر'}).textContent).toBe('تعذّر تحميل نتائج المتجر'))
 })
 it('reports zero results without implying deliverability',async()=>{
  fx.products.mockResolvedValue({items:[],total:0,page:1,pageSize:24})
  mount('/shop?q=missing')
  await screen.findByText('لا توجد نتائج مطابقة')
  expect(screen.getByRole('status',{name:'ملخص نتائج المتجر'}).textContent).toBe('لا توجد نتائج لهذا البحث أو القسم')
  expect(screen.queryByText('اكتشف منتجات موثوقة قابلة للتوصيل')).toBeNull()
 })
 it('reports a failed catalog rather than claiming availability',async()=>{
  fx.products.mockResolvedValue({items:[],total:0,page:1,pageSize:24,unavailable:true})
  mount('/shop')
  await screen.findByText('تعذّر جلب قائمة المنتجات. تحقّق من الاتصال ثم أعد المحاولة.')
  expect(screen.getByRole('status',{name:'ملخص نتائج المتجر'}).textContent).toBe('تعذّر تحميل نتائج المتجر')
 })
})
