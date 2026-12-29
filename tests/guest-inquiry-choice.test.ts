import {describe,it,expect} from 'vitest'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {guestInquiryUrl, buildGuestInquiryText, guestCartInquiryNames} from '../src/lib/guest-inquiry'
import {PHARMACY_WHATSAPP_NUMBERS} from '../src/lib/whatsapp/order-message'
import {ProductInquiryLink} from '../src/components/store/ProductInquiryLink'
import {readFileSync} from 'node:fs'

describe('two confirmed guest inquiry contacts',()=>{
  const names=['كريم مرطب','Sunscreen SPF 50']
  it('keeps default and explicit primary backwards compatible',()=>{
    expect(guestInquiryUrl(names)).toBe(guestInquiryUrl(names,null,'primary'))
    expect(new URL(guestInquiryUrl(names)).pathname).toBe('/'+PHARMACY_WHATSAPP_NUMBERS[0])
  })
  it('selects secondary with identical bounded names-only draft',()=>{
    const primary=new URL(guestInquiryUrl(names,'المنصورة','primary'))
    const secondary=new URL(guestInquiryUrl(names,'المنصورة','secondary'))
    expect(secondary.pathname).toBe('/'+PHARMACY_WHATSAPP_NUMBERS[1])
    expect(secondary.searchParams.get('text')).toBe(primary.searchParams.get('text'))
    expect(secondary.searchParams.get('text')).toBe(buildGuestInquiryText(names))
    expect(secondary.searchParams.get('text')).not.toContain('المنصورة')
  })
  it('keeps a long Unicode name safe to URL-encode without exceeding the existing 80-unit limit',()=>{
    const name='A'.repeat(79)+'𐐀'
    for(const contact of ['primary','secondary'] as const) {
      const url=new URL(guestInquiryUrl([name],null,contact))
      expect(url.searchParams.get('text')).toBe(buildGuestInquiryText(['A'.repeat(79)]))
    }
  })
  it('does not allow arbitrary destination strings, URLs or object values',()=>{
    for(const value of ['999999999999','https://other.invalid',PHARMACY_WHATSAPP_NUMBERS[1],{number:'123'},null]) {
      const url=new URL(guestInquiryUrl(names,null,value as never))
      expect(url.origin).toBe('https://wa.me')
      expect(url.pathname).toBe('/'+PHARMACY_WHATSAPP_NUMBERS[0])
    }
  })
  it('renders explicit primary and secondary draft links with pharmacy recipients only, no checkout',()=>{
    const html=renderToStaticMarkup(createElement(ProductInquiryLink,{productName:names[0]}))
    const links=Array.from(html.matchAll(/href="(https:\/\/wa\.me\/[^"]+)"/g),m=>new URL(m[1]))
    expect(links).toHaveLength(2)
    expect(links.map(link=>link.pathname)).toEqual(PHARMACY_WHATSAPP_NUMBERS.map(n=>'/'+n))
    expect(links.every(link=>link.searchParams.get('text')===buildGuestInquiryText([names[0]]))).toBe(true)
    expect(html).toContain('الرقم الأساسي')
    expect(html).toContain('الرقم الإضافي')
    expect(html).not.toMatch(/\/checkout|\/auth|target="_blank"/)
  })
})

describe('both contacts depend on current verified cart product identity',()=>{
  const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222', x='33333333-3333-4333-8333-333333333333'
  const list=[{productId:a},{productId:b}]
  const product=(id:string,requires_prescription:boolean|null,name_ar:string|null='كريم')=>({isSuccess:true,isFetching:false,isError:false,fetchStatus:'idle' as const,data:{product:{id,requires_prescription,name_ar,status:'approved',is_public:true}}})
  it('returns only product names, not cart IDs or quantities',()=>{
    expect(guestCartInquiryNames(list,[product(a,false),product(b,false,'شامبو')])).toEqual(['كريم','شامبو'])
  })
  it('fails closed for RX, unknown prescription, wrong ID, pending, missing or empty name',()=>{
    for(const invalid of [product(b,true),product(b,null),product(x,false),{...product(b,false),isFetching:true},{...product(b,false),fetchStatus:'paused' as const},{...product(b,false),isSuccess:false},{...product(b,false),data:null},product(b,false,'  ')]) {
      expect(guestCartInquiryNames(list,[product(a,false),invalid])).toBeNull()
    }
    expect(guestCartInquiryNames(list,[product(a,false)])).toBeNull()
    expect(guestCartInquiryNames([],[])).toBeNull()
  })
  it('renders both cart anchors only behind the same verification gate',()=>{
    const src=readFileSync(new URL('../src/components/store/GuestQuoteCart.tsx',import.meta.url),'utf8')
    const verified=src.indexOf('{verified ? (')
    const end=src.indexOf(') : (',verified)
    expect(src.slice(verified,end)).toContain('primary')
    expect(src.slice(verified,end)).toContain('secondary')
    expect(src).toContain('guestCartInquiryNames(list, products)')
    expect(src).not.toMatch(/\/checkout|window\.open|\.send\(/)
  })
})
