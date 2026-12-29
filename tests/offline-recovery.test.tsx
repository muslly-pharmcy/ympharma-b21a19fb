// @vitest-environment jsdom
import {afterEach,beforeEach,describe,it,expect} from 'vitest'
import {render,screen,cleanup,fireEvent,act} from '@testing-library/react'
import {createRootRoute,createRoute,createMemoryHistory,createRouter,RouterProvider,Outlet} from '@tanstack/react-router'
import {Route} from '@/routes/offline'
const root=createRootRoute({component:Outlet})
const offline=Route.update({id:'/offline',path:'/offline',getParentRoute:()=>root} as never)
const home=createRoute({getParentRoute:()=>root,path:'/',component:()=> <h1>واجهة اختبار محلية</h1>})
const saved=Object.getOwnPropertyDescriptor(window.navigator,'onLine')
let online=false
beforeEach(()=>{online=false;Object.defineProperty(window.navigator,'onLine',{configurable:true,get:()=>online})})
afterEach(()=>{cleanup();if(saved)Object.defineProperty(window.navigator,'onLine',saved);else delete (window.navigator as unknown as Record<string,unknown>).onLine})
function mount(){
 const router=createRouter({routeTree:root.addChildren([offline,home]),history:createMemoryHistory({initialEntries:['/offline']})})
 render(<RouterProvider router={router}/>)
 return router
}
function change(value:boolean){act(()=>{online=value;window.dispatchEvent(new Event(value?'online':'offline'))})}
describe('offline route reconnect and retry (local router)',()=>{
 it('offers owner-confirmed landline for manual inquiry even without internet',async()=>{
  const router=mount()
  await screen.findByRole('heading',{name:'أنت الآن دون اتصال'})
  const phone=screen.getByRole('link',{name:/الهاتف الأرضي/})
  expect(phone.getAttribute('href')).toBe('tel:+9672358921')
  expect(phone.textContent).toContain('+967 2 358 921')
  expect(router.state.location.pathname).toBe('/offline')
  change(true);await screen.findByRole('heading',{name:'جرّب العودة إلى الموقع'})
  expect(screen.getByRole('link',{name:/الهاتف الأرضي/}).getAttribute('href')).toBe('tel:+9672358921')
 })
 it('initial offline state honestly explains the limitation',async()=>{
  mount();await screen.findByRole('heading',{name:'أنت الآن دون اتصال'})
  expect(screen.getByRole('status').textContent).toContain('لا يوجد اتصال')
 })
 it('online transition updates the status without claiming service health',async()=>{
  mount();await screen.findByRole('heading',{name:'أنت الآن دون اتصال'})
  change(true)
  const status=await screen.findByRole('status')
  expect(status.textContent).toContain('المتصفح')
  await screen.findByRole('heading',{name:'جرّب العودة إلى الموقع'})
  expect(screen.queryByText('أنت الآن دون اتصال')).toBeNull()
  change(false);await screen.findByRole('heading',{name:'أنت الآن دون اتصال'})
 })
 it('retry navigates off the offline route without a reload or automatic navigation',async()=>{
  const router=mount();await screen.findByRole('heading',{name:'أنت الآن دون اتصال'})
  change(true);await screen.findByRole('heading',{name:'جرّب العودة إلى الموقع'})
  expect(router.state.location.pathname).toBe('/offline')
  const retry=screen.getByRole('link',{name:'إعادة المحاولة'})
  expect(retry.getAttribute('href')).toBe('/')
  fireEvent.click(retry);await screen.findByRole('heading',{name:'واجهة اختبار محلية'})
  expect(router.state.location.pathname).toBe('/')
 })
})
