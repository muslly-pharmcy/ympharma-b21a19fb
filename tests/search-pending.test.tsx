// @vitest-environment jsdom
import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest'
import {render,screen,cleanup,fireEvent,waitFor} from '@testing-library/react'
import {createRootRoute,createMemoryHistory,createRouter,RouterProvider,Outlet} from '@tanstack/react-router'
import {QueryClient,QueryClientProvider,onlineManager} from '@tanstack/react-query'
import {Route} from '@/routes/search'
const fx=vi.hoisted(()=>({products:vi.fn()}))
vi.mock('@/lib/catalog.functions',()=>({listProducts:fx.products}))
vi.mock('@/components/store/ProductImage',()=>({ProductImage:()=>null}))
vi.mock('@/components/store/ProductGuideLink',()=>({ProductGuideLink:()=>null}))
vi.mock('@/shared/branding',()=>({PHARMACY:{whatsappUrl:'https://example.invalid'}}))
const root=createRootRoute({component:Outlet})
const search=Route.update({id:'/search',path:'/search',getParentRoute:()=>root} as never)
const clients:QueryClient[]=[]
function mount(path='/search?q=synthetic'){
  const router=createRouter({routeTree:root.addChildren([search]),history:createMemoryHistory({initialEntries:[path]})})
  const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}})
  clients.push(client)
  render(<QueryClientProvider client={client}><RouterProvider router={router}/></QueryClientProvider>)
}
const originalOnline=onlineManager.isOnline()
beforeEach(()=>{vi.clearAllMocks();onlineManager.setOnline(true);fx.products.mockResolvedValue({items:[],total:0})})
afterEach(()=>{cleanup();clients.splice(0).forEach(c=>c.clear());onlineManager.setOnline(originalOnline)})
describe('search results status with actual router and query client',()=>{
  it('paused initial query does not misreport a definitive empty result',async()=>{
    onlineManager.setOnline(false);mount()
    await screen.findByText('البحث في الموقع')
    expect(screen.queryByText(/لم نجد اسمًا مطابقًا/)).toBeNull()
    expect((await screen.findByRole('status')).textContent).toContain('اتصال')
    expect(fx.products).not.toHaveBeenCalled()
  })
  it('reconnect runs the intended query and confirms empty only after response',async()=>{
    onlineManager.setOnline(false);mount()
    await screen.findByText('البحث في الموقع')
    expect(screen.queryByText(/لم نجد اسمًا مطابقًا/)).toBeNull()
    onlineManager.setOnline(true)
    await screen.findByText(/لم نجد اسمًا مطابقًا/)
    expect(fx.products).toHaveBeenCalledWith({data:{search:'synthetic',page:1,pageSize:24,publicOnly:true}})
  })
  it('fetching initial query announces loading',async()=>{
    fx.products.mockImplementation(()=>new Promise(()=>{}));mount()
    await screen.findByText('جاري البحث...')
    expect(screen.getByRole('status').textContent).toContain('جاري البحث')
    expect(screen.queryByText(/لم نجد اسمًا مطابقًا/)).toBeNull()
  })
  it('confirmed empty successful data retains no matches',async()=>{
    mount();await screen.findByText(/لم نجد اسمًا مطابقًا/)
    expect(screen.queryByText('جاري البحث...')).toBeNull()
  })
  it('error keeps retry message and short query keeps prompt',async()=>{
    fx.products.mockRejectedValueOnce(new Error('synthetic'));mount()
    await screen.findByText(/تعذّر البحث الآن/)
    fireEvent.click(screen.getByRole('button',{name:'أعد المحاولة'}))
    await screen.findByText(/لم نجد اسمًا مطابقًا/)
    await waitFor(()=>expect(fx.products).toHaveBeenCalledTimes(2))
    cleanup();mount('/search?q=x')
    await screen.findByText(/اكتب حرفين/)
    expect(fx.products).toHaveBeenCalledTimes(2)
  })
})
