import React from 'react'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
const mock = vi.hoisted(() => ({
  product: { data: null as Record<string, unknown> | null, error: null as unknown },
  barcodes: { data: [] as unknown[] | null, error: null as unknown },
  routerInvalidate: vi.fn(), reset: vi.fn(), refetch: vi.fn(),
  queryState: {data: undefined as unknown,isLoading:false,isError:false},
  missing: new Error('SYNTHETIC_NOT_FOUND'),
}))
vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    const builder = {validator: () => builder, middleware: () => builder, handler: (handler: unknown) => handler}
    return builder
  },
  useServerFn: (fn: unknown) => fn,
}))
vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (config: object) => ({...config,useLoaderData:()=>({detail:undefined}),useParams:()=>({productId:'synthetic'})}),
  notFound:()=>mock.missing, useRouter:()=>({invalidate:mock.routerInvalidate}),
  useNavigate:()=>vi.fn(), Link:({children}:{children:React.ReactNode})=><span>{children}</span>,
}))
vi.mock('@tanstack/react-query',()=>({
  useQuery: ({queryKey}:{queryKey:unknown[]})=>queryKey.length===3?{...mock.queryState,refetch:mock.refetch}:{data:[]},
  useMutation:()=>({mutate:vi.fn()}),useQueryClient:()=>({invalidateQueries:vi.fn()}),
}))
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:()=>{}}))
vi.mock('@/lib/catalog-media-policy',()=>({signCatalogMedia:vi.fn()}))
vi.mock('@/lib/supabase-public.server',()=>({getPublicSupabase:()=>({
  from: (table:string) => {
    const builder = {select:()=>builder,eq:()=>builder,maybeSingle:async()=>mock.product}
    if(table==='catalog_products') return builder
    if(table==='catalog_barcodes') return {select:()=>({eq:async()=>mock.barcodes})}
    throw new Error('unexpected synthetic table')
  }
})}))
vi.mock('@/lib/storefront.functions',()=>({listProductImageUrls:vi.fn()}))
vi.mock('@/lib/cart.functions',()=>({addToCart:vi.fn()}))
vi.mock('@/context/AuthContext',()=>({useAuth:()=>({isAuthenticated:false,isLoading:false})}))
vi.mock('@/lib/guest-cart-store',()=>({addGuestLine:vi.fn()}))
vi.mock('@/components/store/ProductImage',()=>({ProductImage:()=>null}))
vi.mock('@/components/store/ProductInquiryLink',()=>({ProductInquiryLink:()=>null}))
vi.mock('@/components/store/ProductAiGuide',()=>({ProductAiGuide:()=>null}))
vi.mock('@/components/store/PharmacologyPanel',()=>({PharmacologyPanel:()=>null}))
import { getProduct } from '@/lib/catalog.functions'
import { Route } from '@/routes/product.$productId'
const id='11111111-1111-4111-8111-111111111111'
const product={id,name_ar:'صنف اختباري',is_public:true,status:'approved'}
const read=()=>getProduct({data:{id}})
const load=()=>Route.options ? (Route.options.loader as unknown as (x:{params:{productId:string}})=>Promise<unknown>)({params:{productId:id}}) : (Route as unknown as {loader:(x:{params:{productId:string}})=>Promise<unknown>}).loader({params:{productId:id}})
const outbound=vi.fn(()=>{throw new Error('SYNTHETIC_TEST_NETWORK_DENIED')})
vi.stubGlobal('fetch',outbound)
afterAll(()=>vi.unstubAllGlobals())
afterEach(()=>{ expect(outbound).not.toHaveBeenCalled(); cleanup();mock.product={data:null,error:null};mock.barcodes={data:[],error:null};mock.queryState={data:undefined,isLoading:false,isError:false};vi.clearAllMocks() })
describe('Product detail source states',()=>{
  it('finds a public product and preserves an empty barcode list',async()=>{
    mock.product.data=product
    await expect(read()).resolves.toEqual({product,barcodes:[]})
    await expect(load()).resolves.toEqual({product,detail:{product,barcodes:[]}})
  })
  it('missing product remains a genuine not-found',async()=>{
    await expect(read()).resolves.toBeNull()
    await expect(load()).rejects.toBe(mock.missing)
  })
  it('source outage rejects rather than returning not-found', async()=>{
    mock.product.error={message:'synthetic backend detail'}
    await expect(read()).rejects.toThrow('تعذّر تحميل بيانات الصنف مؤقتًا')
    await expect(load()).rejects.not.toBe(mock.missing)
    mock.product={data:product,error:null}
    await expect(load()).resolves.toEqual({product,detail:{product,barcodes:[]}})
  })
  it('barcode outage is not represented as an empty verified barcode list',async()=>{
    mock.product.data=product
    mock.barcodes={data:null,error:{message:'synthetic backend detail'}}
    await expect(read()).rejects.toThrow('تعذّر تحميل بيانات الصنف مؤقتًا')
  })
  it('route loading failure has a recovery action and no raw technical message',()=>{
    const C=(Route as unknown as {errorComponent:React.ComponentType<{error:Error;reset:()=>void}>}).errorComponent
    render(<C error={new Error('synthetic backend detail')} reset={mock.reset}/>)
    expect(screen.queryByText(/synthetic backend detail/)).toBeNull()
    fireEvent.click(screen.getByRole('button',{name:'إعادة المحاولة'}))
    expect(mock.reset).toHaveBeenCalledOnce()
    expect(mock.routerInvalidate).toHaveBeenCalledOnce()
  })
  it('a failed refresh does not leave stale product purchase actions visible',()=>{
    mock.queryState={data:{product},isLoading:false,isError:true}
    const C=(Route as unknown as {component:React.ComponentType}).component
    render(<C/>)
    expect(screen.queryByText('صنف اختباري')).toBeNull()
    fireEvent.click(screen.getByRole('button',{name:'إعادة المحاولة'}))
    expect(mock.refetch).toHaveBeenCalledOnce()
  })
})
