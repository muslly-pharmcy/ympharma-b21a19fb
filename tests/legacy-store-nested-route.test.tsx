// @vitest-environment jsdom
import {afterEach,describe,it,expect} from 'vitest'
import {cleanup,render,screen,waitFor} from '@testing-library/react'
import {createRootRoute,createRoute,createRouter,createMemoryHistory,RouterProvider,Outlet} from '@tanstack/react-router'
import {Route as actualStoreRoute} from '@/routes/_authenticated/store'
afterEach(cleanup)
function makeRouter(path:string){
  const root=createRootRoute({component:Outlet})
  // Real parent beforeLoad + component options from the application route.
  // A benign child displays the router-resolved parameter; no server/DB calls.
  const store=createRoute({getParentRoute:()=>root,path:'/store',
    beforeLoad:actualStoreRoute.options.beforeLoad as never,
    component:actualStoreRoute.options.component})
  const child=createRoute({getParentRoute:()=>store,path:'$code',
    component:()=> <p>Resolved code: {child.useParams().code}</p>})
  const shop=createRoute({getParentRoute:()=>root,path:'/shop',
    component:()=> <p>Canonical shop</p>})
  return createRouter({routeTree:root.addChildren([store.addChildren([child]),shop]),
    history:createMemoryHistory({initialEntries:[path]})})
}
describe('actual legacy store parent route in memory router',()=>{
  it.each(['/store','/store/'])('redirects index %s only to canonical shop',async path=>{
    const router=makeRouter(path)
    render(<RouterProvider router={router}/>)
    await screen.findByText('Canonical shop')
    expect(router.state.location.pathname).toBe('/shop')
  })
  it('preserves nested code and renders child through parent Outlet',async()=>{
    const router=makeRouter('/store/SYNTH-CODE')
    render(<RouterProvider router={router}/>)
    await screen.findByText('Resolved code: SYNTH-CODE')
    expect(router.state.location.pathname).toBe('/store/SYNTH-CODE')
    expect(screen.queryByText('Canonical shop')).toBeNull()
    await waitFor(()=>expect(router.state.status).toBe('idle'))
  })
})
