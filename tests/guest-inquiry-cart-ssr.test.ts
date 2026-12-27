import { describe,it,expect,vi } from 'vitest'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { GuestQuoteCart } from '../src/components/store/GuestQuoteCart'
import { buildGuestInquiryText } from '../src/lib/guest-inquiry'
import { PHARMACY_WHATSAPP_NUMBERS } from '../src/lib/whatsapp/order-message'

const state=vi.hoisted(()=>({
  rows:[{productId:'synthetic-a',quantity:7},{productId:'synthetic-b',quantity:9}],
  results:[] as Array<ReturnType<typeof row>>,
}))
vi.mock('@tanstack/react-query',()=>({useQueries:()=>state.results}))
vi.mock('@tanstack/react-router',()=>({Link:({children}:{children:ReactNode})=>children}))
vi.mock('@/lib/catalog.functions',()=>({getProduct:()=>{throw Error('No external product reads permitted')}}))
vi.mock('@/lib/guest-cart-store',()=>({changeGuestLine:()=>{throw Error('No cart mutation permitted')},clearGuestLines:()=>{throw Error('No cart mutation permitted')}}))
vi.mock('@/lib/use-guest-cart',()=>({useGuestCart:()=>state.rows}))
const row=(id:string,name:string,rx:boolean|null=false)=>({isSuccess:true,isPending:false,isError:false,isFetching:false,data:{product:{id,name_ar:name,requires_prescription:rx}}})
const ready=[row('synthetic-a','كريم اختبار'),row('synthetic-b','شامبو اختبار')]
const links=(html:string)=>Array.from(html.matchAll(/href="(https:\/\/wa\.me\/[^"]+)"/g),m=>new URL(m[1]))
describe('guest cart real SSR draft controls',()=>{
  it('renders both explicit approved drafts with identical names only and no quantity/checkout',()=>{
    state.results=ready
    const rendered=renderToStaticMarkup(createElement(GuestQuoteCart))
    const urls=links(rendered)
    expect(urls.map(url=>url.pathname)).toEqual(PHARMACY_WHATSAPP_NUMBERS.map(n=>'/'+n))
    expect(urls.map(url=>url.searchParams.get('text'))).toEqual([buildGuestInquiryText(['كريم اختبار','شامبو اختبار']),buildGuestInquiryText(['كريم اختبار','شامبو اختبار'])])
    expect(rendered).not.toContain('/checkout')
  })
  it.each([row('synthetic-b','وصفة اختبار',true),row('synthetic-b','غير متحقق',null),row('wrong-id','غير متحقق'),{...ready[1],isFetching:true}])('renders neither draft if any product gate fails: %s',invalid=>{
    state.results=[ready[0],invalid]
    const rendered=renderToStaticMarkup(createElement(GuestQuoteCart))
    expect(links(rendered)).toHaveLength(0)
    expect(rendered).toContain('راجع الأصناف قبل فتح طلب التأكيد')
  })
})
