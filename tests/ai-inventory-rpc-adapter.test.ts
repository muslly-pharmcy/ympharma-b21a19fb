import { describe, expect, it, vi } from 'vitest'
import { quantityMilli, scopedCatalogSearch, scopedLowStock, scopedProductRollup } from '@/lib/ai/inventory-rpc.server'
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const actor={userId:id(1),organizationId:id(2),branchId:id(3)}
const product=id(4)
const client=(data:unknown,error:unknown=null)=>({rpc:vi.fn().mockResolvedValue({data,error})})
const row={id:product,name_ar:'test',name_en:null,barcode:null,identity_scope:'approved_public_local_stock_record',store_code:null,supplier_name_text:null,generic_name:null,brand:null}
const search={source:'scoped_catalog_identity',stock_amount_claimed:false,retail_price_claimed:false,clinical_verified:false,total_matching:1,returned_count:1,truncated:false,items:[row]}
const f={query:'test',code:'',supplier:'',limit:15}
describe('scoped inventory RPC response gate',()=>{
 it('preserves a precise scoped total and request scope',async()=>{
  const c=client({mode:'product',product_id:product,tracked_batch_count:100000,total_on_hand:'12500.125'})
  expect(await scopedProductRollup(c,actor,product)).toEqual({stock_total:12500.125,tracked_batch_count:100000})
  expect(c.rpc).toHaveBeenCalledWith('ai_stock_rollup_v1',{p_actor_user:actor.userId,p_organization:actor.organizationId,p_branch:actor.branchId,p_product:product,p_threshold:null})
 })
 it('distinguishes no evidence from an actual zero stock',async()=>{
  expect(await scopedProductRollup(client({mode:'product',product_id:product,tracked_batch_count:0,total_on_hand:null}),actor,product)).toEqual({stock_total:null,tracked_batch_count:0})
  expect(await scopedProductRollup(client({mode:'product',product_id:product,tracked_batch_count:1,total_on_hand:'0.000'}),actor,product)).toMatchObject({stock_total:0})
 })
 it.each([null,0,'NaN','1.0001','-1.000','999999999999999999.999','Infinity',''])('rejects malformed or unsafe numeric: %s',v=>expect(()=>quantityMilli(v)).toThrow())
 it('rejects failed storage, missing identity and mismatched product',async()=>{
   for(const c of [client(null,{message:'failed'}),client({mode:'product',product_id:id(8),tracked_batch_count:1,total_on_hand:'1.000'}),client({mode:'product',product_id:product,tracked_batch_count:1,total_on_hand:null})])await expect(scopedProductRollup(c,actor,product)).rejects.toThrow()
   const c=client({})
   await expect(scopedProductRollup(c,{...actor,branchId:'bad'},product)).rejects.toThrow()
   expect(c.rpc).not.toHaveBeenCalled()
 })
 it('returns a labelled exact count with no unexpected ownership fields',async()=>{
   const c=client({...search,items:[{...row,price:4000,organization_id:id(99)}]})
   const v=await scopedCatalogSearch(c,actor,f)
   expect(v.items).toEqual([row]);expect(v.total_matching).toBe(1)
 })
 it('rejects private metadata on shared public records or false count/flags',async()=>{
  for(const data of [{...search,items:[{...row,supplier_name_text:'hidden'}]},{...search,total_matching:2},{...search,clinical_verified:true},{...search,items:[row,row],returned_count:2,total_matching:2}])await expect(scopedCatalogSearch(client(data),actor,f)).rejects.toThrow()
 })
 it('clamps to verified low-stock preview without claiming sellable availability',async()=>{
  const v=await scopedLowStock(client({mode:'low_stock',tracked_only:true,threshold:'5.000',total_matching:1,items:[{product_id:product,total_on_hand:'0.125',tracked_batch_count:1}]}),actor,5)
  expect(v).toEqual({threshold:5,tracked_only:true,total_matching:1,returned_count:1,truncated:false,items:[{product_id:product,total_on_hand:0.125,tracked_batch_count:1}]})
  expect(await scopedLowStock(client({mode:'low_stock',tracked_only:true,threshold:'1.001',total_matching:0,items:[]}),actor,1.001)).toMatchObject({total_matching:0})
  await expect(scopedLowStock(client({mode:'low_stock',tracked_only:true,threshold:'5.000',total_matching:3,items:[]}),actor,5)).rejects.toThrow()
 })
})

describe('scoped read-only batch and expiry preview',()=>{
 const batch={id:id(21),product_id:product,warehouse_id:id(22),qty_on_hand:'2.125',qty_reserved:'1.000',expiry_date:'2027-01-15',batch_no:'fixture'}
 const d={mode:'product',product_id:product,as_of:null,horizon_days:null,on_hand_not_sellable:true,total_batches:1,returned_count:1,truncated:false,items:[batch]}
 it('keeps on-hand explicitly separate from sellable and validates exact product',async()=>{
   const {scopedStockPreview}=await import('@/lib/ai/inventory-rpc.server')
   const r=await scopedStockPreview(client(d),actor,{product,limit:20})
   expect(r).toMatchObject({on_hand_not_sellable:true,batches:[{qty_on_hand:2.125,qty_reserved:1}]})
   for(const data of [{...d,items:[{...batch,product_id:id(99)}]},{...d,items:[{...batch,qty_on_hand:'0.000'}]},{...d,items:[{...batch,qty_reserved:null}]},{...d,total_batches:2}]){
     await expect(scopedStockPreview(client(data),actor,{product,limit:20})).rejects.toThrow()
   }
 })
 it('rejects expired or beyond-window rows and reports only verified preview',async()=>{
   const {scopedStockPreview}=await import('@/lib/ai/inventory-rpc.server')
   const opt={days:30,asOf:'2027-01-01',limit:50}
   const ex={...d,mode:'expiry',product_id:null,as_of:opt.asOf,horizon_days:opt.days}
   expect(await scopedStockPreview(client(ex),actor,opt)).toMatchObject({as_of:opt.asOf,horizon_days:30,items:[{expiry_date:'2027-01-15'}]})
   for(const expiry_date of ['2026-12-31','2027-02-01','2027-02-30',null]){
     await expect(scopedStockPreview(client({...ex,items:[{...batch,expiry_date}]}),actor,opt)).rejects.toThrow()
   }
 })
})
