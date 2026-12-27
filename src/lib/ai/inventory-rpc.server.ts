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

function isoDate(x: unknown):x is string {
 if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false
 const d=new Date(x+'T00:00:00Z')
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===x
}
export async function scopedStockPreview(client:RpcClient,actor:Source,options:{product:string;limit:number}|{days:number;asOf:string;limit:number}){
 const product='product' in options?options.product:null
 const days='days' in options?options.days:null
 const asOf='asOf' in options?options.asOf:null
 const limit=options.limit
 if(!Number.isSafeInteger(limit)||limit<1||limit>50||
 (product!==null&&!isUuid(product))||
 (days!==null&&(!Number.isSafeInteger(days)||days<1||days>365||!isoDate(asOf))))throw unavailable()
 const x=await call(client,'ai_scoped_stock_preview_v1',{...scope(actor),p_product:product,p_as_of:asOf,p_days:days,p_limit:limit})
 if(x.mode!==(product===null?'expiry':'product')||x.product_id!==product||x.as_of!==asOf||x.horizon_days!==days||x.on_hand_not_sellable!==true||
 !count(x.total_batches)||!count(x.returned_count)||!Array.isArray(x.items)||x.returned_count!==Math.min(limit,x.total_batches)||x.items.length!==x.returned_count||x.truncated!==(x.total_batches>x.returned_count))throw unavailable()
 const cutoff=days===null?null:new Date(Date.parse(asOf+'T00:00:00Z')+days*86400000).toISOString().slice(0,10)
 const seen=new Set<string>();let lastDate='',lastId=''
 const items=x.items.map(r=>{
  if(!isObj(r)||!isUuid(r.id)||!isUuid(r.product_id)||!isUuid(r.warehouse_id)||seen.has(r.id)||(product!==null&&r.product_id!==product)||
    (r.expiry_date!==null&&!isoDate(r.expiry_date))||!optionalText(r.batch_no))throw unavailable()
  if(asOf!==null&&cutoff!==null&&(!isoDate(r.expiry_date)||r.expiry_date<asOf||r.expiry_date>cutoff))throw unavailable()
  const sortDate=r.expiry_date===null?'9999-99-99':String(r.expiry_date)
  if(sortDate<lastDate||(sortDate===lastDate&&r.id<lastId))throw unavailable()
  const on=quantityMilli(r.qty_on_hand),reserved=quantityMilli(r.qty_reserved)
  if(on<=0)throw unavailable()
  lastDate=sortDate;lastId=r.id;seen.add(r.id)
  return {id:r.id,product_id:r.product_id,warehouse_id:r.warehouse_id,qty_on_hand:on/1000,qty_reserved:reserved/1000,expiry_date:r.expiry_date,batch_no:r.batch_no}
 })
 const preview={total_batches:x.total_batches,returned_count:items.length,truncated:x.truncated,on_hand_not_sellable:true}
 return product===null?{...preview,horizon_days:days,as_of:asOf,items}:{...preview,batches:items}
}
