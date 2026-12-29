// @vitest-environment jsdom
import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest'
import {cleanup,fireEvent,render,screen} from '@testing-library/react'
import {parseHoldQuote,quoteCanBeHeld,type HoldQuote} from '@/lib/store/pharmacy-hold'
import {PharmacyHoldPanel} from '@/components/store/PharmacyHoldPanel'

const fx=vi.hoisted(()=>({invoke:vi.fn()}))
vi.mock('@/context/AuthContext',()=>({useAuth:()=>({session:{user:{id:'synthetic-user'}}})}))
vi.mock('@/integrations/supabase/client',()=>({supabase:{functions:{invoke:fx.invoke}}}))

const A='11111111-1111-4111-8111-111111111111', B='22222222-2222-4222-8222-222222222222'
const items=[{product_id:A,quantity:2},{product_id:B,quantity:1}]
const rows=items.map(it=>({...it,product:{id:it.product_id,name_ar:'Synthetic item',status:'approved',is_public:true,requires_prescription:false}}))
function payload(values:unknown[]){
  return {type:'merchandise_quote',subtotal:'1500.0000',currency:'YER',stock_reserved:false,
    items:items.map((it,i)=>({...it,unit:'box',available:values[i]}))}
}
beforeEach(()=>{fx.invoke.mockReset();window.localStorage.clear()})
afterEach(cleanup)

describe('ordinary quote availability: unknown is not confirmed stock',()=>{
  it.each([null,undefined,'true',0])('does not allow an unknown availability receipt %s',unknown=>{
    const quote=parseHoldQuote(payload([true,unknown]),items)
    expect(quote?.lines[1].available).toBeNull()
    expect(quote && quoteCanBeHeld(quote)).toBe(false)
  })
  it('does not approve an empty quote, and retains explicit unavailable/confirmed distinctions',()=>{
    const empty:HoldQuote={subtotal:'0.0000',currency:'YER',lines:[]}
    expect(quoteCanBeHeld(empty)).toBe(false)
    expect(quoteCanBeHeld(parseHoldQuote(payload([true,false]),items)!)).toBe(false)
    expect(quoteCanBeHeld(parseHoldQuote(payload([true,true]),items)!)).toBe(true)
  })
  it('actual panel shows unknown separately and does not offer reservation',async()=>{
    fx.invoke.mockResolvedValueOnce({data:payload([true,null]),error:null})
    render(<PharmacyHoldPanel userId="synthetic-user" rows={rows} cartReady/>)
    fireEvent.click(screen.getByRole('button',{name:'تحقّق من التوفر للحجز المؤقت'}))
    await screen.findByText('التوفر غير مؤكّد')
    expect(screen.getByText('لم يتأكد توفر جميع الأصناف للحجز. لم يُطلب حجز هذه الكميات؛ تابع بالاستفسار عبر واتساب.')).toBeTruthy()
    expect(screen.queryByRole('button',{name:'أؤكّد الحجز المؤقت'})).toBeNull()
    expect(fx.invoke).toHaveBeenCalledTimes(1)
    expect(fx.invoke).toHaveBeenCalledWith('storefront-checkout',{body:{action:'quote',items}})
  })
  it('actual panel preserves explicit unavailable and confirmed options separately',async()=>{
    fx.invoke.mockResolvedValueOnce({data:payload([true,false]),error:null})
    const v=render(<PharmacyHoldPanel userId="synthetic-user" rows={rows} cartReady/>)
    fireEvent.click(screen.getByRole('button',{name:'تحقّق من التوفر للحجز المؤقت'}))
    await screen.findByText('غير متوفر للحجز')
    expect(screen.queryByRole('button',{name:'أؤكّد الحجز المؤقت'})).toBeNull()
    v.unmount()
    fx.invoke.mockResolvedValueOnce({data:payload([true,true]),error:null})
    render(<PharmacyHoldPanel userId="synthetic-user" rows={rows} cartReady/>)
    fireEvent.click(screen.getByRole('button',{name:'تحقّق من التوفر للحجز المؤقت'}))
    expect(await screen.findByRole('button',{name:'أؤكّد الحجز المؤقت'})).toBeTruthy()
    // Do not click reserve. Exactly two quote-only synthetic responses.
    expect(fx.invoke).toHaveBeenCalledTimes(2)
    expect(fx.invoke.mock.calls.every(([,o])=>o.body.action==='quote')).toBe(true)
  })
})
