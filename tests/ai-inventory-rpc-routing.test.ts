import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
const { rpc, from }=vi.hoisted(()=>({rpc:vi.fn(),from:vi.fn()}))
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{rpc,from}}))
import {getTool} from '@/lib/ai/tools.server'
import type { Actor } from '@/lib/session.server'
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const actor={userId:id(1),organizationId:id(2),branchId:id(3),roles:[],orgRole:'pharmacist'} as Actor
const call=(key:string,input:Record<string,unknown>)=>getTool(key)!.execute({actor},input)
const shared={id:id(4),name_ar:'fixture',name_en:null,barcode:null,identity_scope:'approved_public_local_stock_record',store_code:null,supplier_name_text:null,generic_name:null,brand:null}
describe('inventory RPC only on explicit gate',()=>{
 beforeEach(()=>{vi.resetAllMocks();vi.stubEnv('AI_INVENTORY_RPC_V1','true')})
 afterEach(()=>vi.unstubAllEnvs())
 it('routes a private scoped search to the authorized server RPC without legacy view',async()=>{
  rpc.mockResolvedValue({error:null,data:{source:'scoped_catalog_identity',stock_amount_claimed:false,retail_price_claimed:false,clinical_verified:false,total_matching:1,returned_count:1,truncated:false,items:[shared]}})
  expect(await call('search_products',{query:'fixture'})).toMatchObject({ok:true,data:{items:[shared]}})
  expect(rpc).toHaveBeenCalledWith('ai_scoped_catalog_search_v1',{p_actor_user:actor.userId,p_organization:actor.organizationId,p_branch:actor.branchId,p_query:'fixture',p_code:null,p_supplier:null,p_limit:15})
  expect(from).not.toHaveBeenCalled()
 })
 it('returns a precise low-stock preview without a legacy fallback when storage fails',async()=>{
  rpc.mockResolvedValueOnce({error:null,data:{mode:'low_stock',tracked_only:true,threshold:'10',total_matching:1,items:[{product_id:shared.id,total_on_hand:'0.125',tracked_batch_count:1000}]}})
  expect(await call('list_low_stock',{})).toMatchObject({ok:true,data:{items:[{product_id:shared.id,total_on_hand:0.125}]}})
  rpc.mockResolvedValueOnce({error:{message:'blocked'},data:null})
  expect(await call('list_low_stock',{})).toMatchObject({ok:false})
  expect(from).not.toHaveBeenCalled()
 })
 it('routes expiry previews through the catalog-scoped RPC, never a legacy view',async()=>{
  const today=new Date().toISOString().slice(0,10)
  rpc.mockResolvedValueOnce({error:null,data:{mode:'expiry',product_id:null,as_of:today,horizon_days:60,on_hand_not_sellable:true,total_batches:1,returned_count:1,truncated:false,items:[{id:id(11),product_id:shared.id,warehouse_id:id(12),expiry_date:today,batch_no:'fixture',qty_on_hand:'1.000',qty_reserved:'0.000'}]}})
  expect(await call('list_expiring_soon',{days:60})).toMatchObject({ok:true,data:{total_batches:1,returned_count:1,on_hand_not_sellable:true,items:[{product_id:shared.id}]}})
  expect(rpc).toHaveBeenCalledWith('ai_scoped_stock_preview_v1',{p_actor_user:actor.userId,p_organization:actor.organizationId,p_branch:actor.branchId,p_product:null,p_as_of:today,p_days:60,p_limit:50})
  rpc.mockResolvedValueOnce({error:{message:'failed'},data:null})
  expect(await call('list_expiring_soon',{days:60})).toMatchObject({ok:false})
  expect(from).not.toHaveBeenCalled()
 })
 it('never invokes candidate RPC with flag absent and branch search remains safely denied',async()=>{
  vi.stubEnv('AI_INVENTORY_RPC_V1','')
  expect(await call('search_products',{query:'fixture'})).toMatchObject({ok:false})
  expect(rpc).not.toHaveBeenCalled()
  expect(from).not.toHaveBeenCalled()
 })
})
