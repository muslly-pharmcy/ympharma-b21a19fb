import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { cartHydrationReady, cartProductEligible, publicCartProductEligible } from '../src/lib/cart-review-policy'
import { buildCheckoutInquiryNames } from '../src/lib/checkout-policy'
import { buildHoldItems } from '../src/lib/store/pharmacy-hold'
import { guestCartInquiryNames } from '../src/lib/guest-inquiry'

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const valid = {id:A, name_ar:'Dove', requires_prescription:false, status:'approved', is_public:true}
const row = (product: unknown) => ({product_id:A,quantity:2,product}) as Parameters<typeof buildHoldItems>[0][number]
describe('cart review identity and hydration',()=>{
  it.each([null, undefined, {id:A}, {...valid,id:B}, {...valid,requires_prescription:true}, {...valid,requires_prescription:null}, {...valid,requires_prescription:'false'}, {...valid,requires_prescription:0}])('rejects uncertain or mismatched product %j', product=>{
    expect(cartProductEligible(A,product)).toBe(false)
    expect(buildCheckoutInquiryNames([row(product)],20)).toBeNull()
    expect(buildHoldItems([row(product)])).toBeNull()
    expect(publicCartProductEligible(A,product)).toBe(false)
  })
  it('preserves explicit false matching approved public path',()=>{
    expect(cartProductEligible(A,valid)).toBe(true)
    expect(publicCartProductEligible(A,valid)).toBe(true)
    expect(publicCartProductEligible(A,{...valid,is_public:null})).toBe(false)
    expect(publicCartProductEligible(A,{...valid,status:'draft'})).toBe(false)
    for (const p of [{...valid,status:'draft'}, {...valid,is_public:null}, {...valid,status:undefined}]) {
      expect(buildCheckoutInquiryNames([row(p)],20)).toBeNull()
      expect(buildHoldItems([row(p)])).toBeNull()
    }
    expect(buildCheckoutInquiryNames([row(valid)],20)).toEqual(['Dove'])
    expect(buildHoldItems([row(valid)])).toEqual([{product_id:A,quantity:2}])
  })
  const ready={isSuccess:true,isFetching:false,isError:false,fetchStatus:'idle'}
  it.each([{isFetching:true,fetchStatus:'fetching'}, {isError:true}, {isSuccess:false}, {fetchStatus:'paused'}])('blocks checkout/hold during hydration uncertainty %j',delta=>{
    expect(cartHydrationReady({...ready,...delta})).toBe(false)
  })
  it('preserves guest #221 identity/current hydration rules',()=>{
    const lines=[{productId:A}]
    const result={isSuccess:true,isFetching:false,isError:false,fetchStatus:'idle' as const,data:{product:valid}}
    expect(guestCartInquiryNames(lines,[result])).toEqual(['Dove'])
    for (const state of [
      {...result,fetchStatus:undefined},{...result,isError:undefined},{...result,isError:true},
      {...result,isFetching:undefined},{...result,isSuccess:'yes'},{...result,isFetching:0},
      {...result,fetchStatus:'fetching'},{...result,fetchStatus:'paused'},
      {...result,data:{product:{...valid,status:'draft'}}},
      {...result,data:{product:{...valid,is_public:false}}},
      {...result,data:{product:{...valid,is_public:undefined}}},
    ]) expect(guestCartInquiryNames(lines,[state as never])).toBeNull()
    expect(guestCartInquiryNames(lines,[{...result,isFetching:true}])).toBeNull()
    expect(guestCartInquiryNames(lines,[{...result,data:{product:{...valid,id:B}}}])).toBeNull()
  })
  it('both authenticated writes require fresh product match; removal retained',()=>{
    const source=readFileSync(new URL('../src/lib/cart.functions.ts',import.meta.url),'utf8')
    const add=source.slice(source.indexOf('export const addToCart'), source.indexOf('export const removeFromCart'))
    const qty=source.slice(source.indexOf('export const setCartQuantity'))
    expect(add.indexOf('publicCartProductEligible(data.productId, product)')).toBeLessThan(add.indexOf('.insert('))
    expect(qty.indexOf('publicCartProductEligible(item.product_id, product)')).toBeLessThan(qty.indexOf('.update('))
    expect(source.slice(source.indexOf('export const removeFromCart'),source.indexOf('export const setCartQuantity'))).toContain('.delete()')
  })
})
