import { afterEach,beforeEach,describe,it,expect,vi } from 'vitest'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { GuestQuoteCart } from '../src/components/store/GuestQuoteCart'
import { buildGuestInquiryText } from '../src/lib/guest-inquiry'
import { PHARMACY_WHATSAPP_NUMBERS } from '../src/lib/whatsapp/order-message'

const state=vi.hoisted(()=>({
  rows:[{productId:'10000000-0000-4000-8000-000000000001',quantity:7},{productId:'10000000-0000-4000-8000-000000000002',quantity:9}],
  results:[] as Array<ReturnType<typeof row>>,
}))
const [idA,idB]=state.rows.map(line=>line.productId)
vi.mock('@tanstack/react-query',()=>({useQueries:()=>state.results}))
vi.mock('@tanstack/react-router',()=>({Link:({children,to}:{children:ReactNode;to:string})=>createElement('a',{href:to},children)}))
vi.mock('@/lib/catalog.functions',()=>({getProduct:()=>{throw Error('No external product reads permitted')}}))
vi.mock('@/lib/guest-cart-store',()=>({changeGuestLine:()=>{throw Error('No cart mutation permitted')},clearGuestLines:()=>{throw Error('No cart mutation permitted')}}))
vi.mock('@/lib/use-guest-cart',()=>({useGuestCart:()=>state.rows}))
const row=(id:string,name:string,rx:boolean|null=false)=>({
  isSuccess:true,isPending:false,isError:false,isFetching:false,
  fetchStatus:'idle' as 'idle'|'paused'|'fetching',
  data:{product:{id,name_ar:name,requires_prescription:rx,status:'approved' as string|null,is_public:true as boolean|null}},
})
const ready=[row(idA,'كريم اختبار'),row(idB,'شامبو اختبار')]
const links=(html:string)=>Array.from(html.matchAll(/href="(https:\/\/wa\.me\/[^"]+)"/g),m=>new URL(m[1]))
describe('guest cart real SSR draft controls',()=>{
  beforeEach(()=>{
    state.rows=[{productId:idA,quantity:7},{productId:idB,quantity:9}]
    state.results=ready
    vi.stubGlobal('fetch',vi.fn(()=>Promise.reject(Error('No network permitted'))))
  })
  afterEach(()=>{
    expect(globalThis.fetch).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
  it('renders both explicit approved drafts with identical names only and no quantity/checkout',()=>{
    const rendered=renderToStaticMarkup(createElement(GuestQuoteCart))
    const urls=links(rendered)
    const expected='مرحبًا، أستفسر عن توفر الأصناف التالية:\n- كريم اختبار\n- شامبو اختبار'
    expect(buildGuestInquiryText(['كريم اختبار','شامبو اختبار'])).toBe(expected)
    expect(urls.map(url=>url.pathname)).toEqual(PHARMACY_WHATSAPP_NUMBERS.map(n=>'/'+n))
    expect(urls.map(url=>url.searchParams.get('text'))).toEqual([expected,expected])
    expect(rendered).not.toContain('/checkout')
  })
  it.each([
    ['prescription',row(idB,'وصفة اختبار',true)],
    ['unverified prescription',row(idB,'غير متحقق',null)],
    ['wrong ID',row('10000000-0000-4000-8000-000000000003','غير متحقق')],
    ['fetching',{...ready[1],isFetching:true,fetchStatus:'fetching' as const}],
    ['paused',{...ready[1],fetchStatus:'paused' as const}],
    ['error',{...ready[1],isError:true}],
    ['private',{...ready[1],data:{product:{...ready[1].data.product,is_public:false}}}],
    ['draft',{...ready[1],data:{product:{...ready[1].data.product,status:'draft'}}}],
    ['unknown status',{...ready[1],data:{product:{...ready[1].data.product,status:null}}}],
    ['unknown visibility',{...ready[1],data:{product:{...ready[1].data.product,is_public:null}}}],
  ] as const)('renders neither draft if any product gate fails: %s',(_label,invalid)=>{
    state.results=[ready[0],invalid]
    const rendered=renderToStaticMarkup(createElement(GuestQuoteCart))
    expect(links(rendered)).toHaveLength(0)
    expect(rendered).toContain('راجع الأصناف قبل فتح طلب التأكيد')
    expect(rendered).not.toContain('/checkout')
  })
  it('rejects a matching malformed ID even when all other properties appear ready',()=>{
    state.rows=[{productId:idA,quantity:7},{productId:'synthetic-b',quantity:9}]
    state.results=[ready[0],row('synthetic-b','غير متحقق')]
    const rendered=renderToStaticMarkup(createElement(GuestQuoteCart))
    expect(links(rendered)).toHaveLength(0)
    expect(rendered).toContain('راجع الأصناف قبل فتح طلب التأكيد')
    expect(rendered).not.toContain('/checkout')
  })
})
