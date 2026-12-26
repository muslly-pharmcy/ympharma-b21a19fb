import type { Actor } from '../session.server'

type RpcClient = { rpc(name: string, params: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }> }
type Source = Pick<Actor,'userId'|'organizationId'|'branchId'>
type Obj = Record<string, unknown>
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const isUuid=(x: unknown):x is string=>typeof x==='string'&&uuid.test(x)
const isObj=(x:unknown):x is Obj=>!!x&&typeof x==='object'&&!Array.isArray(x)
const count=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0
const optionalText=(x:unknown)=>x===null||typeof x==='string'
const unavailable=()=>new Error('Scoped inventory response unavailable')
function scope(s:Source) {
 if (!isUuid(s.userId) || !isUuid(s.organizationId) || (s.branchId!==null&&!isUuid(s.branchId))) throw unavailable()
 return {p_actor_user:s.userId,p_organization:s.organizationId,p_branch:s.branchId}
}
// JSONB emits PostgreSQL NUMERIC as decimal text: never silently coerce missing,
// nonnumeric, truncated or unsafe precision into a numerical zero.
export function quantityMilli(value:unknown): number {
 if(typeof value!=='string')throw unavailable()
 const m=/^(\d+)(?:\.(\d{1,3}))?$/.exec(value)
 if(!m)throw unavailable()
 const n=Number(m[1])*1000+Number((m[2]??'').padEnd(3,'0'))
 if(!Number.isSafeInteger(n))throw unavailable()
 const roundtrip=String(n/1000);const x=/^(\d+)(?:\.(\d{1,3}))?$/.exec(roundtrip)
 if(!x||Number(x[1])*1000+Number((x[2]??'').padEnd(3,'0'))!==n)throw unavailable()
 return n
}
async function call(client:RpcClient,name:string,params:Obj):Promise<Obj> {
 const result=await client.rpc(name,params)
 if(result.error!==null||!isObj(result.data))throw unavailable()
 return result.data
}
export const inventoryRpcEnabled=()=>process.env['AI_INVENTORY_RPC_V1']==='true'
export async function scopedProductRollup(client:RpcClient,actor:Source,product:string) {
 if(!isUuid(product))throw unavailable()
 const x=await call(client,'ai_stock_rollup_v1',{...scope(actor),p_product:product,p_threshold:null})
 if(x.mode!=='product'||x.product_id!==product||!count(x.tracked_batch_count))throw unavailable()
 if(x.tracked_batch_count===0){if(x.total_on_hand!==null)throw unavailable();return {stock_total:null,tracked_batch_count:0}}
 return {stock_total:quantityMilli(x.total_on_hand)/1000,tracked_batch_count:x.tracked_batch_count}
}
export async function scopedLowStock(client:RpcClient,actor:Source,threshold:number) {
 if(!Number.isFinite(threshold)||threshold<0)throw unavailable()
 const thresholdMilli=quantityMilli(String(threshold))
 const x=await call(client,'ai_stock_rollup_v1',{...scope(actor),p_product:null,p_threshold:threshold})
 if(x.mode!=='low_stock'||x.tracked_only!==true||quantityMilli(x.threshold)!==thresholdMilli||
 !count(x.total_matching)||!Array.isArray(x.items)||x.items.length!==Math.min(25,x.total_matching))throw unavailable()
 const seen=new Set<string>();let last=-1
 const items=x.items.map(row=>{
   if(!isObj(row)||!isUuid(row.product_id)||seen.has(row.product_id)||!count(row.tracked_batch_count)||row.tracked_batch_count===0)throw unavailable()
   const n=quantityMilli(row.total_on_hand)
   if(n>thresholdMilli||n<last)throw unavailable()
   last=n;seen.add(row.product_id)
   return {product_id:row.product_id,total_on_hand:n/1000,tracked_batch_count:row.tracked_batch_count}
 })
 return {threshold,tracked_only:true,total_matching:x.total_matching,returned_count:items.length,truncated:x.total_matching>items.length,items}
}
export async function scopedCatalogSearch(client:RpcClient,actor:Source,filters:{query:string;code:string;supplier:string;limit:number}) {
 if(!Number.isSafeInteger(filters.limit)||filters.limit<1||filters.limit>50)throw unavailable()
 const x=await call(client,'ai_scoped_catalog_search_v1',{...scope(actor),p_query:filters.query||null,p_code:filters.code||null,p_supplier:filters.supplier||null,p_limit:filters.limit})
 if(x.source!=='scoped_catalog_identity'||x.stock_amount_claimed!==false||x.retail_price_claimed!==false||x.clinical_verified!==false||!count(x.total_matching)||!count(x.returned_count)||!Array.isArray(x.items)||x.items.length!==x.returned_count||x.returned_count!==Math.min(x.total_matching,filters.limit)||x.truncated!==(x.total_matching>x.returned_count))throw unavailable()
 const seen=new Set<string>()
 const items=x.items.map(row=>{
   if(!isObj(row)||!isUuid(row.id)||seen.has(row.id)||typeof row.name_ar!=='string'||!row.name_ar.trim()||!optionalText(row.name_en)||!optionalText(row.barcode)||!['organization_owned','approved_public_local_stock_record'].includes(String(row.identity_scope)))throw unavailable()
   for(const k of ['store_code','supplier_name_text','generic_name','brand']){
     if(!optionalText(row[k])||(row.identity_scope==='approved_public_local_stock_record'&&row[k]!==null))throw unavailable()
   }
   seen.add(row.id)
   // Explicit projection prevents extra response fields (retail price, owner,
   // medical guidance, stock amounts) from reaching the agent.
   return {id:row.id,name_ar:row.name_ar,name_en:row.name_en,barcode:row.barcode,
    identity_scope:row.identity_scope,store_code:row.store_code,supplier_name_text:row.supplier_name_text,generic_name:row.generic_name,brand:row.brand}
 })
 return {source:x.source,stock_amount_claimed:false,retail_price_claimed:false,clinical_verified:false,total_matching:x.total_matching,returned_count:items.length,truncated:x.truncated,items}
}
