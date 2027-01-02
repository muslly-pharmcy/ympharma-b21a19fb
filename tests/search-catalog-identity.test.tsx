import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest'
import {render,screen,cleanup,within,fireEvent} from '@testing-library/react'
import {createRootRoute,createRoute,createMemoryHistory,createRouter,RouterProvider,Outlet} from '@tanstack/react-router'
import {QueryClient,QueryClientProvider,onlineManager} from '@tanstack/react-query'
import {Route} from '@/routes/search'
const fx=vi.hoisted(()=>({products:vi.fn()}))
vi.mock('@/lib/catalog.functions',()=>({listProducts:fx.products}))
vi.mock('@/components/store/ProductImage',()=>({ProductImage:()=>null}))
vi.mock('@/components/store/ProductGuideLink',()=>({ProductGuideLink:()=>null}))
vi.mock('@/shared/branding',()=>({PHARMACY:{whatsappUrl:'https://example.invalid'}}))
const root=createRootRoute({component:Outlet})
const search=Route.update({id:'/search',path:'/search',getParentRoute:()=>root} as never)
const paths=['/product/$productId','/contact','/request','/about','/ai-chat']
const routes=paths.map(path=>createRoute({getParentRoute:()=>root,path,component:()=>null}))
const clients:QueryClient[]=[]
function mount(path='/search?q=synthetic'){
 const router=createRouter({routeTree:root.addChildren([search,...routes]),history:createMemoryHistory({initialEntries:[path]})})
 const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}});clients.push(client)
 render(<QueryClientProvider client={client}><RouterProvider router={router}/></QueryClientProvider>)
}
const originalOnline=onlineManager.isOnline()
vi.stubGlobal('scrollTo',()=>{})
const product=(id:string,fields:Record<string,unknown>={})=>({id,name_ar:'صنف اصطناعي',name_en:'Synthetic item',brand:'QA brand',strength:null,dosage_form:null,generic_name:null,manufacturer:null,...fields})
const response=(items:unknown[])=>({items,total:items.length,page:1,pageSize:24})
beforeEach(()=>{vi.clearAllMocks();onlineManager.setOnline(true);fx.products.mockResolvedValue(response([]))})
afterEach(()=>{cleanup();clients.splice(0).forEach(c=>c.clear());onlineManager.setOnline(originalOnline)})
describe('public search card exact recorded product identity, no inferred equivalence',()=>{
 it('renders distinct recorded strengths for two same-name entries, and form and generic independently',async()=>{
  fx.products.mockResolvedValue(response([product('a',{strength:'50 mg',dosage_form:'tablets',generic_name:'QA substance'}),product('b',{strength:'500 mg',dosage_form:'capsules',generic_name:'QA substance'})]))
  mount();await screen.findAllByText('صنف اصطناعي')
  const cards=screen.getAllByRole('article')
  expect(cards.length).toBe(2);
  expect(within(cards[0]).getByText('50 mg')).toBeTruthy();expect(within(cards[0]).queryByText('500 mg')).toBeNull();
  expect(within(cards[1]).getByText('500 mg')).toBeTruthy();expect(within(cards[1]).getByText('capsules')).toBeTruthy()
  expect(within(cards[0]).getByText('QA substance')).toBeTruthy()
  expect(within(cards[0]).getByText('tablets')).toBeTruthy()
  expect(screen.getByText(/النتائج للبحث وليست بدائل علاجية/)).toBeTruthy()
  expect(fx.products).toHaveBeenCalledWith({data:{search:'synthetic',page:1,pageSize:24,publicOnly:true}})
 })
 it('explicitly labels missing strength and form, no inference from names or ingredient JSON',async()=>{
  fx.products.mockResolvedValue(response([product('a',{name_ar:'صنف 50 mg',strength:'   ',dosage_form:null,generic_name:null,active_ingredients:['QA guessed ingredient']})]))
  mount();await screen.findByText('صنف 50 mg')
  const card=screen.getByRole('article');expect(within(card).getAllByText('غير مسجل').length).toBe(2)
  expect(within(card).queryByText('QA guessed ingredient')).toBeNull()
 })
 it('preserves decimal and combined strength literal values exactly without conversion',async()=>{
  fx.products.mockResolvedValue(response([product('a',{strength:'0.5 mg / 2 ml',dosage_form:'محلول',generic_name:'QA item',manufacturer:'QA company'})]))
  mount();await screen.findByText('صنف اصطناعي')
  const card=screen.getByRole('article')
  expect(within(card).getByText('0.5 mg / 2 ml')).toBeTruthy()
  expect(within(card).getByText('محلول')).toBeTruthy()
  expect(within(card).getByText('QA company')).toBeTruthy()
 })
 it('malformed or blank fields safely remain missing; English-only name fallback',async()=>{
  fx.products.mockResolvedValue(response([product('a',{name_ar:' ',name_en:'English QA',strength:{value:50},dosage_form:6,generic_name:' ',manufacturer:[]})]))
  mount();await screen.findByText('English QA')
  const card=screen.getByRole('article');expect(within(card).getAllByText('غير مسجل').length).toBe(2)
  expect(within(card).queryByText('[object Object]')).toBeNull()
 })
 it('confirmed no matches stays distinct from failed search, with no product identity panel',async()=>{
  mount();await screen.findByText(/لم نجد اسمًا مطابقًا/);expect(screen.getByText(/قد لا يكون التركيز أو الشكل مسجلًا/)).toBeTruthy();expect(screen.queryByRole('article')).toBeNull()
  cleanup();fx.products.mockRejectedValueOnce(new Error('synthetic unavailable'));mount();await screen.findByText(/تعذّر البحث الآن/);expect(screen.queryByRole('article')).toBeNull();expect(screen.queryByText(/لم نجد اسمًا مطابقًا/)).toBeNull()
  fireEvent.click(screen.getByRole('button',{name:'أعد المحاولة'}));await screen.findByText(/لم نجد اسمًا مطابقًا/)
 })
})
