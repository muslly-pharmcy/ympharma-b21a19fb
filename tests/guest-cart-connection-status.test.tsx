// @vitest-environment jsdom
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {act,cleanup,render,screen} from '@testing-library/react'
import {createRootRoute,createMemoryHistory,createRouter,RouterProvider} from '@tanstack/react-router'
import {QueryClient,QueryClientProvider,onlineManager} from '@tanstack/react-query'
import {GuestQuoteCart} from '@/components/store/GuestQuoteCart'
const fx=vi.hoisted(()=>({get:vi.fn(),change:vi.fn(),clear:vi.fn(),id:'11111111-1111-4111-8111-111111111111'}))
vi.mock('@/lib/catalog.functions',()=>({getProduct:fx.get}))
vi.mock('@/lib/use-guest-cart',()=>({useGuestCart:()=>[{productId:fx.id,quantity:1}]}))
vi.mock('@/lib/guest-cart-store',()=>({changeGuestLine:fx.change,clearGuestLines:fx.clear}))
const clients:QueryClient[]=[]
const originalOnline=onlineManager.isOnline()
const product={id:fx.id,name_ar:'صنف تجريبي',status:'approved',is_public:true,requires_prescription:false}
function mount(cached=false, cachedProduct=product){
 const root=createRootRoute({component:()=> <GuestQuoteCart/>})
 const router=createRouter({routeTree:root,history:createMemoryHistory({initialEntries:['/']})})
 const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}})
 if(cached) client.setQueryData(['storefront','product',fx.id],{product:cachedProduct})
 clients.push(client)
 render(<QueryClientProvider client={client}><RouterProvider router={router}/></QueryClientProvider>)
}
beforeEach(()=>{vi.clearAllMocks();onlineManager.setOnline(true);fx.get.mockResolvedValue({product})})
afterEach(()=>{cleanup();clients.splice(0).forEach(c=>c.clear());onlineManager.setOnline(originalOnline)})
describe('guest cart product verification connectivity',()=>{
 it('announces paused verification instead of endless loading, then recovers on reconnect',async()=>{
  onlineManager.setOnline(false);mount()
  expect((await screen.findByRole('status',{name:'حالة التحقق من الصنف'})).textContent).toContain('الاتصال')
  expect(screen.queryByText('جارٍ التحقق من الصنف…')).toBeNull()
  expect(screen.queryByRole('link',{name:/اسأل الصيدلية عن التوفر عبر واتساب/})).toBeNull()
  expect(fx.get).not.toHaveBeenCalled()
  act(()=>onlineManager.setOnline(true))
  await screen.findByText('صنف تجريبي')
  expect(screen.getByRole('link',{name:/اسأل الصيدلية عن التوفر عبر واتساب/})).toBeTruthy()
  expect(fx.get).toHaveBeenCalledTimes(1)
  expect(fx.change).not.toHaveBeenCalled()
 })
 it('stale cached product shows connection wait and no inquiry link',async()=>{
  onlineManager.setOnline(false);mount(true)
  expect((await screen.findByRole('status',{name:'حالة التحقق من الصنف'})).textContent).toContain('الاتصال')
  expect(screen.queryByText('صنف تجريبي')).toBeNull()
  expect(screen.queryByRole('link',{name:/اسأل الصيدلية عن التوفر عبر واتساب/})).toBeNull()
  expect(fx.get).not.toHaveBeenCalled()
 })
 it('does not label a stale cached product as unavailable until verification resumes',async()=>{
  const unapproved={...product,status:'draft'}
  onlineManager.setOnline(false);mount(true,unapproved)
  await screen.findByRole('status',{name:'حالة التحقق من الصنف'})
  expect(screen.queryByText(/هذا الصنف غير صالح/)).toBeNull()
  expect(screen.queryByRole('link',{name:/اسأل الصيدلية عن التوفر عبر واتساب/})).toBeNull()
  fx.get.mockResolvedValue({product:unapproved})
  act(()=>onlineManager.setOnline(true))
  await screen.findByText(/هذا الصنف غير صالح/)
  expect(screen.queryByRole('link',{name:/اسأل الصيدلية عن التوفر عبر واتساب/})).toBeNull()
 })
 it('preserves ordinary fetching and confirmed product behavior',async()=>{
  let resolve!: (v:{product:typeof product})=>void
  fx.get.mockImplementation(()=>new Promise(r=>{resolve=r}))
  mount()
  await screen.findByText('جارٍ التحقق من الصنف…')
  expect(screen.queryByText('صنف تجريبي')).toBeNull()
  act(()=>resolve({product}))
  await screen.findByText('صنف تجريبي')
  expect(screen.getByRole('link',{name:/استفسر عبر واتساب الإضافي/})).toBeTruthy()
 })
 it('preserves failed fetch retry control and does not open inquiry',async()=>{
  fx.get.mockRejectedValueOnce(Error('synthetic failure'));mount()
  await screen.findByRole('button',{name:'تعذّر جلب الصنف؛ أعد المحاولة'})
  expect(screen.queryByRole('link',{name:/اسأل الصيدلية عن التوفر عبر واتساب/})).toBeNull()
 })
})
