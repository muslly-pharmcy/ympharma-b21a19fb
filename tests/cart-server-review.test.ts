import { describe, expect, it, vi } from 'vitest'
vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    const chain = { middleware: () => chain, validator: () => chain, handler: (fn: unknown) => fn }
    return chain
  },
}))
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }))
import { addToCart, setCartQuantity, removeFromCart } from '../src/lib/cart.functions'

const A='11111111-1111-4111-8111-111111111111', B='22222222-2222-4222-8222-222222222222', ITEM='33333333-3333-4333-8333-333333333333'
const eligible={id:A,requires_prescription:false,status:'approved',is_public:true}
type Handler = (args: {data: Record<string,unknown>; context: unknown}) => Promise<unknown>
function mockDb(product: unknown, item: unknown = {id:ITEM,user_id:B,product_id:A,quantity:1}, error: unknown = null, receipt?: unknown){
  const writes: string[]=[], filters: unknown[][]=[]
  const sb={from(table:string){
    let action='read', quantity=1
    const chain={
      select:()=>chain,eq:(key:string,value:unknown)=>{if(action==='write')filters.push([key,value]);return chain},
      maybeSingle:async()=>table==='catalog_products'?{data:product,error}:action==='write'?{data:receipt===undefined?{id:ITEM,user_id:B,product_id:A,quantity}:receipt,error:null}:{data:item,error:null},
      insert:()=>{writes.push('insert');return chain},
      update:(input:{quantity:number})=>{quantity=input.quantity;action='write';writes.push('update');return chain},
      delete:()=>{action='write';writes.push('delete');return chain},
      single:async()=>({data:{id:ITEM,user_id:B,product_id:A,quantity:1},error:null}),
      then:(resolve:(v:unknown)=>void)=>resolve({data:null,error:action==='write'?null:null}),
    }
    return chain
  }}
  return {writes,filters,context:{supabase:sb,userId:B}}
}
const add=addToCart as unknown as Handler, qty=setCartQuantity as unknown as Handler, remove=removeFromCart as unknown as Handler
describe('authenticated cart handler boundary (mock DB only)',()=>{
  it.each([null,{...eligible,id:B},{...eligible,requires_prescription:true},{...eligible,requires_prescription:null},{...eligible,requires_prescription:'false'},{...eligible,is_public:null}])('denies uncertain product without writes %j',async product=>{
    const a=mockDb(product); await expect(add({data:{productId:A,quantity:1},context:a.context})).rejects.toThrow(); expect(a.writes).toEqual([])
    const b=mockDb(product); await expect(qty({data:{itemId:ITEM,quantity:2},context:b.context})).rejects.toThrow(); expect(b.writes).toEqual([])
  })
  it('allows valid exact false quantity change, denies mismatched cart item, and leaves removal available',async()=>{
    const a=mockDb(eligible); await expect(qty({data:{itemId:ITEM,quantity:2},context:a.context})).resolves.toEqual({ok:true});expect(a.writes).toEqual(['update'])
    const b=mockDb(eligible,{id:B,product_id:A});await expect(qty({data:{itemId:ITEM,quantity:2},context:b.context})).rejects.toThrow();expect(b.writes).toEqual([])
    const c=mockDb(null);await expect(remove({data:{itemId:ITEM},context:c.context})).resolves.toEqual({ok:true});expect(c.writes).toEqual(['delete'])
    const d=mockDb(eligible,null);await expect(add({data:{productId:A,quantity:1},context:d.context})).resolves.toMatchObject({ok:true});expect(d.writes).toEqual(['insert'])
  })
  it('increment validates returned row and exact scoped CAS filters; conflicts fail closed',async()=>{
    const a=mockDb(eligible)
    await expect(add({data:{productId:A,quantity:1},context:a.context})).resolves.toMatchObject({ok:true,quantity:2})
    expect(a.filters).toEqual([['id',ITEM],['user_id',B],['product_id',A],['quantity',1]])
    for (const item of [{id:ITEM,user_id:A,product_id:A,quantity:1},{id:ITEM,user_id:B,product_id:B,quantity:1},{id:ITEM,user_id:B,product_id:A,quantity:NaN},{id:ITEM,user_id:B,product_id:A,quantity:0}]) {
      const x=mockDb(eligible,item);await expect(add({data:{productId:A,quantity:1},context:x.context})).rejects.toThrow();expect(x.writes).toEqual([])
    }
    for (const receipt of [null,{id:ITEM,user_id:A,product_id:A,quantity:2},{id:ITEM,user_id:B,product_id:A,quantity:1}]) {
      const x=mockDb(eligible,undefined,null,receipt);await expect(add({data:{productId:A,quantity:1},context:x.context})).rejects.toThrow();expect(x.writes).toEqual(['update'])
    }
  })
  it('denies failed product read without writes',async()=>{
    const a=mockDb(eligible,undefined,{message:'failed'})
    await expect(add({data:{productId:A,quantity:1},context:a.context})).rejects.toThrow('failed')
    expect(a.writes).toEqual([])
  })
})
