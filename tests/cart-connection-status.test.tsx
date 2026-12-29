// @vitest-environment jsdom
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {act,cleanup,render,screen,waitFor} from '@testing-library/react'
import {createRootRoute,createMemoryHistory,createRouter,RouterProvider,Outlet} from '@tanstack/react-router'
import {QueryClient,QueryClientProvider,onlineManager} from '@tanstack/react-query'
import {Route} from '@/routes/cart'
const fx=vi.hoisted(()=>({load:vi.fn(),remove:vi.fn(),quantity:vi.fn()}))
vi.mock('@/context/AuthContext',()=>({useAuth:()=>({user:{id:'synthetic-account'},isLoading:false})}))
vi.mock('@/lib/use-guest-cart',()=>({useGuestCart:()=>[]}))
vi.mock('@/components/store/GuestQuoteCart',()=>({GuestQuoteCart:()=>null}))
vi.mock('@/components/store/CartSafetyPanel',()=>({CartSafetyPanel:()=>null}))
vi.mock('@/lib/cart.functions',()=>({listCart:fx.load,removeFromCart:fx.remove,setCartQuantity:fx.quantity}))
const root=createRootRoute({component:Outlet})
const cart=Route.update({id:'/cart',path:'/cart',getParentRoute:()=>root} as never)
const clients:QueryClient[]=[]
const originalOnline=onlineManager.isOnline()
const key=['cart','items','synthetic-account']
function mount(cached=false){
 const router=createRouter({routeTree:root.addChildren([cart]),history:createMemoryHistory({initialEntries:['/cart']})})
 const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}})
 if(cached) client.setQueryData(key,[])
 clients.push(client)
 render(<QueryClientProvider client={client}><RouterProvider router={router}/></QueryClientProvider>)
 return client
}
beforeEach(()=>{vi.clearAllMocks();onlineManager.setOnline(true);fx.load.mockResolvedValue([])})
afterEach(()=>{cleanup();clients.splice(0).forEach(c=>c.clear());onlineManager.setOnline(originalOnline)})
describe('account cart connectivity using synthetic data',()=>{
 it('does not misreport an unqueried offline cart as empty',async()=>{
  onlineManager.setOnline(false);mount()
  await screen.findByText('سلة التسوق')
  expect(screen.queryByText('السلة فارغة حالياً')).toBeNull()
  expect(screen.getByRole('status',{name:'حالة تحميل السلة'}).textContent).toContain('الاتصال')
  expect(screen.queryByText('(0 صنف)')).toBeNull()
  expect(fx.load).not.toHaveBeenCalled()
 })
 it('reconnect confirms empty only after successful response',async()=>{
  onlineManager.setOnline(false);mount()
  await screen.findByRole('status',{name:'حالة تحميل السلة'})
  act(()=>onlineManager.setOnline(true))
  await screen.findByText('السلة فارغة حالياً')
  expect(screen.getByText('(0 صنف)')).toBeTruthy()
  expect(fx.load).toHaveBeenCalledTimes(1)
 })
 it('does not assert zero based on stale empty cache during an offline refresh',async()=>{
  onlineManager.setOnline(false);mount(true)
  await screen.findByText('سلة التسوق')
  expect(screen.queryByText('السلة فارغة حالياً')).toBeNull()
  expect(screen.getByRole('status',{name:'حالة تحميل السلة'}).textContent).toContain('الاتصال')
  expect(screen.queryByText('(0 صنف)')).toBeNull()
 })
 it('retains successful empty and explicit error outcomes',async()=>{
  mount()
  await screen.findByText('السلة فارغة حالياً')
  expect(screen.getByText('(0 صنف)')).toBeTruthy()
  cleanup()
  fx.load.mockRejectedValueOnce(new Error('synthetic failure'))
  mount()
  await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('تعذّر تحميل سلة التسوق'))
  expect(screen.queryByText('السلة فارغة حالياً')).toBeNull()
  expect(screen.queryByText('(0 صنف)')).toBeNull()
 })
})
