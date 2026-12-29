// @vitest-environment jsdom
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react'
import {createRootRoute,createMemoryHistory,createRouter,RouterProvider,Outlet} from '@tanstack/react-router'
import {QueryClient,QueryClientProvider} from '@tanstack/react-query'
import {Route} from '@/routes/product.$productId'
const fx=vi.hoisted(()=>({get:vi.fn(),images:vi.fn(),add:vi.fn()}))
vi.mock('@/lib/catalog.functions',()=>({getProduct:fx.get}))
vi.mock('@/lib/storefront.functions',()=>({listProductImageUrls:fx.images}))
vi.mock('@/lib/cart.functions',()=>({addToCart:fx.add}))
vi.mock('@/context/AuthContext',()=>({useAuth:()=>({isAuthenticated:false,isLoading:false})}))
vi.mock('@/lib/guest-cart-store',()=>({addGuestLine:fx.add}))
vi.mock('@/components/store/ProductImage',()=>({ProductImage:({product,alt,approvedOnly}:{product:{primary_image_url:string|null},alt:string,approvedOnly:boolean})=>
 <div data-testid="gallery-main" data-source={product.primary_image_url??''} data-approved={String(approvedOnly)} aria-label={alt}/>}))
vi.mock('@/components/store/ProductInquiryLink',()=>({ProductInquiryLink:()=>null}))
vi.mock('@/components/store/ProductAiGuide',()=>({ProductAiGuide:()=>null}))
vi.mock('@/components/store/PharmacologyPanel',()=>({PharmacologyPanel:()=>null}))
const A='11111111-1111-4111-8111-111111111111', B='22222222-2222-4222-8222-222222222222'
const img=(n:string)=>({url:'https://example.invalid/'+n,alt:'صورة '+n,kind:n==='front'?'primary':'gallery'})
const front=img('front'),back=img('back'),side=img('side')
const root=createRootRoute({component:Outlet})
const route=Route.update({id:'/product/$productId',path:'/product/$productId',getParentRoute:()=>root} as never)
const clients:QueryClient[]=[]
function mount(id=A){
 const router=createRouter({routeTree:root.addChildren([route]),history:createMemoryHistory({initialEntries:['/product/'+id]})})
 const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}})
 clients.push(client);render(<QueryClientProvider client={client}><RouterProvider router={router}/></QueryClientProvider>)
 return {router,client}
}
const main=()=>screen.getByTestId('gallery-main')
const pick=(n:number)=>screen.getByRole('button',{name:new RegExp('عرض الصورة '+n)})
beforeEach(()=>{vi.clearAllMocks();fx.get.mockImplementation(({data})=>Promise.resolve({product:{id:data.id,name_ar:'صنف تجريبي',name_en:'TEST',requires_prescription:false}}));fx.images.mockResolvedValue([front,back,side])})
afterEach(()=>{cleanup();clients.splice(0).forEach(c=>c.clear())})
describe('approved product gallery navigation',()=>{
 it('changes the main visible photo and announces selected thumbnail',async()=>{
  mount();await waitFor(()=>expect(main().getAttribute('data-source')).toBe(front.url))
  expect(main().getAttribute('data-approved')).toBe('true')
  expect(pick(1).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(pick(2))
  expect(main().getAttribute('data-source')).toBe(back.url)
  expect(main().getAttribute('aria-label')).toBe(back.alt)
  expect(pick(2).getAttribute('aria-pressed')).toBe('true')
  expect(pick(1).getAttribute('aria-pressed')).toBe('false')
  expect(fx.add).not.toHaveBeenCalled()
 })
 it('only uses the active approved list after refresh and never revives an old selection',async()=>{
  const {client}=mount();await screen.findByRole('button',{name:/عرض الصورة 2/});fireEvent.click(pick(2))
  const replacement=img('front-new')
  act(()=>client.setQueryData(['storefront','product',A,'images'],[replacement,side]))
  await waitFor(()=>expect(main().getAttribute('data-source')).toBe(replacement.url))
  act(()=>client.setQueryData(['storefront','product',A,'images'],[replacement,back]))
  await screen.findByRole('button',{name:/عرض الصورة 2.*صورة back/})
  await waitFor(()=>expect(main().getAttribute('data-source')).toBe(replacement.url))
 })
 it('caps unique thumbnails and clears a selection no longer in the visible gallery',async()=>{
  const rest=Array.from({length:8},(_,i)=>img('extra'+i))
  fx.images.mockResolvedValue([front,front,back,...rest]);const {client}=mount()
  await screen.findByRole('button',{name:/عرض الصورة 8/})
  expect(screen.getAllByRole('button',{name:/عرض الصورة/})).toHaveLength(8)
  fireEvent.click(pick(2))
  expect(main().getAttribute('data-source')).toBe(back.url)
  act(()=>client.setQueryData(['storefront','product',A,'images'],[...rest,back]))
  await waitFor(()=>expect(main().getAttribute('data-source')).toBe(rest[0].url))
  act(()=>client.setQueryData(['storefront','product',A,'images'],[front,back]))
  await screen.findByRole('button',{name:/عرض الصورة 2.*صورة back/})
  await waitFor(()=>expect(main().getAttribute('data-source')).toBe(front.url))
 })
 it('one image needs no gallery controls; an absent list remains neutral',async()=>{
  fx.images.mockResolvedValue([front]);const {client}=mount()
  await waitFor(()=>expect(main().getAttribute('data-source')).toBe(front.url))
  expect(screen.queryByRole('button',{name:/عرض الصورة/})).toBeNull()
  act(()=>client.setQueryData(['storefront','product',A,'images'],[]))
  await waitFor(()=>expect(main().getAttribute('data-source')).toBe(''))
  expect(main().getAttribute('data-approved')).toBe('true')
 })
 it('navigation to a different product resets image selection',async()=>{
  fx.images.mockImplementation(({data})=>Promise.resolve(data.productId===A?[front,back]:[side,back]))
  const {router}=mount();await screen.findByRole('button',{name:/عرض الصورة 2/});fireEvent.click(pick(2))
  await act(async()=>{await router.navigate({to:'/product/$productId',params:{productId:B}})})
  await waitFor(()=>expect(main().getAttribute('data-source')).toBe(side.url))
  expect(pick(1).getAttribute('aria-pressed')).toBe('true')
 })
})
