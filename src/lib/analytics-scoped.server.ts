// Explicit tenant + effective branch; measures only known, countable source facts.
// No raw patient/AI/loyalty records returned, no fabricated totals or fixed-cap sums.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/integrations/supabase/types'
import type { Actor } from './session.server'
import type { AnalyticsSnapshot, Count, SeriesPoint, InventoryHealth, AiUsage, CampaignPerf, ExecutiveKpis } from './analytics-contract'
type Scope = Pick<Actor,'organizationId'|'branchId'> & { verifiedBranchIds?: readonly string[] }
type Db = SupabaseClient<Database>
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const DAY=86400000, OFFSET=3*3600000
function localStart(now:Date) {return Math.floor((now.getTime()+OFFSET)/DAY)*DAY-OFFSET}
function dayLabel(start:number) {return new Date(start+OFFSET).toISOString().slice(0,10)}
const iso=(t:number)=>new Date(t).toISOString()
function numberCount(value:unknown):Count {
  return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0 ? value:null
}
async function exactCount(query:PromiseLike<{count:number|null;error:unknown}>):Promise<Count> {
  try {const r=await query;return r.error?null:numberCount(r.count)} catch{return null}
}
function assertScope(s:Scope) {
  if (!UUID.test(s.organizationId)||!(s.branchId===null||(typeof s.branchId==='string'&&UUID.test(s.branchId)))) {
    throw new Error('نطاق التحليلات غير موثّق')
  }
}
export async function validateAnalyticsScope(s:Scope,db:Db) {
  assertScope(s)
  if(s.branchId!==null) {
    const n=await exactCount(db.from('branches').select('id',{head:true,count:'exact'})
      .eq('organization_id',s.organizationId).eq('id',s.branchId).eq('is_active',true))
    if(n!==1)throw new Error('نطاق الفرع غير موثّق')
    return {organizationId:s.organizationId,branchId:s.branchId,verifiedBranchIds:[s.branchId]}
  }
  // hc_dispenses has no branch FK in the inspected schema. Verify the actual
  // active branch IDs; incomplete lists must not silently widen its scope.
  const r=await db.from('branches').select('id',{count:'exact'})
    .eq('organization_id',s.organizationId).eq('is_active',true).order('id').limit(1000)
  const count=numberCount(r.count)
  if(r.error||count===null||!Array.isArray(r.data)||r.data.length!==count||
    r.data.some(x=>typeof x.id!=='string'||!UUID.test(x.id))||new Set(r.data.map(x=>x.id)).size!==count){
    throw new Error('قائمة فروع المنشأة غير موثّقة أو غير مكتملة')
  }
  return {organizationId:s.organizationId,branchId:null,verifiedBranchIds:r.data.map(x=>x.id)}
}
function dispenseCount(db:Db,s:Scope,from:string,to:string):Promise<Count>{
  let q=db.from('hc_dispenses').select('id',{head:true,count:'exact'})
    .eq('organization_id',s.organizationId).is('deleted_at',null)
    .in('status',['dispensed','completed']).gte('created_at',from).lt('created_at',to)
  if(s.branchId!==null)q=q.eq('branch_id',s.branchId)
  else {
    if(!s.verifiedBranchIds)return Promise.resolve(null)
    if(!s.verifiedBranchIds.length)return Promise.resolve(0)
    q=q.in('branch_id',[...s.verifiedBranchIds])
  }
  return exactCount(q)
}
function customerCount(db:Db,s:Scope,from:string,to:string):Promise<Count>{
  if(s.branchId!==null)return Promise.resolve(null)
  return exactCount(db.from('crm_customers').select('id',{head:true,count:'exact'})
    .eq('organization_id',s.organizationId).gte('created_at',from).lt('created_at',to))
}
async function series(now:Date,days:number,read:(from:string,to:string)=>Promise<Count>):Promise<SeriesPoint[]|null>{
  if(!Number.isInteger(days)||days<1||days>90)throw new Error('فترة التحليلات غير صالحة')
  // Exact count per date, no PostgREST row cap. Bounded four concurrent queries.
  const start=localStart(now)-(days-1)*DAY;const out:SeriesPoint[]=[]
  for(let i=0;i<days;i+=4){
    const dates=Array.from({length:Math.min(4,days-i)},(_,k)=>start+(i+k)*DAY)
    const counts=await Promise.all(dates.map(t=>read(iso(t),iso(Math.min(t+DAY,now.getTime())))))
    if(counts.some(n=>n===null))return null
    dates.forEach((t,k)=>out.push({date:dayLabel(t),value:counts[k]!}))
  }
  return out
}
export function getDispenseSeriesScoped(db:Db,s:Scope,days:number,now=new Date()){
  return series(now,days,(lo,hi)=>dispenseCount(db,s,lo,hi))
}
export function getCustomerSeriesScoped(db:Db,s:Scope,days:number,now=new Date()){
  return s.branchId!==null?Promise.resolve(null):series(now,days,(lo,hi)=>customerCount(db,s,lo,hi))
}
export async function getInventoryScoped(db:Db,s:Scope,now=new Date()):Promise<InventoryHealth>{
  // Explicit warehouse ownership and effective branch. Count *batches*, not products;
  // on-hand quantities are not available-to-sell quantities.
  const base=()=>{
    let q=db.from('inv_stock_batches').select('id,wh_warehouses!inner(id,branches!inner(id))',{head:true,count:'exact'})
      .eq('organization_id',s.organizationId).eq('wh_warehouses.organization_id',s.organizationId)
      .eq('wh_warehouses.is_active',true).eq('wh_warehouses.branches.organization_id',s.organizationId).eq('wh_warehouses.branches.is_active',true)
    if(s.branchId!==null)q=q.eq('wh_warehouses.branch_id',s.branchId)
    return q
  }
  const date=dayLabel(localStart(now)),d30=dayLabel(localStart(now)+30*DAY),d90=dayLabel(localStart(now)+90*DAY)
  const [low,exp30,exp90,total,oos]=await Promise.all([
    exactCount(base().gt('qty_on_hand',0).lte('qty_on_hand',10)),
    exactCount(base().gt('qty_on_hand',0).gte('expiry_date',date).lte('expiry_date',d30)),
    exactCount(base().gt('qty_on_hand',0).gte('expiry_date',date).lte('expiry_date',d90)),
    exactCount(base()),
    exactCount(base().eq('qty_on_hand',0)),
  ])
  return {low_stock:low,expiring_30d:exp30,expiring_90d:exp90,total_batches:total,out_of_stock:oos}
}
export async function getAiScoped(db:Db,s:Scope,now=new Date()):Promise<AiUsage>{
  const result:AiUsage={runs_24h:null,runs_7d:null,tokens_24h:null,tokens_7d:null,avg_latency_ms_7d:null,top_agents:null}
  // air_runs has no branch_id. No unsafe partial totals, raw input/model or top agents.
  if(s.branchId!==null)return result
  const count=(days:number)=>exactCount(db.from('air_runs').select('id',{head:true,count:'exact'})
    .eq('organization_id',s.organizationId).gte('created_at',iso(now.getTime()-days*DAY)).lt('created_at',iso(now.getTime())))
  const [n1,n7]=await Promise.all([count(1),count(7)])
  return {...result,runs_24h:n1,runs_7d:n7}
}
export async function getCampaignsScoped(db:Db,s:Scope):Promise<CampaignPerf[]|null>{
  if(s.branchId!==null)return null
  try{
    const r=await db.from('crm_campaigns').select('id,name,channel,status,audience_size,sent_count,delivered_count,failed_count')
      .eq('organization_id',s.organizationId).order('updated_at',{ascending:false}).order('id',{ascending:true}).limit(10)
    if(r.error||!Array.isArray(r.data))return null
    if(r.data.some(x=>typeof x.id!=='string'||typeof x.name!=='string'||typeof x.channel!=='string'||typeof x.status!=='string'))return null
    return r.data.map(x=>({id:x.id,name:x.name,channel:x.channel,status:x.status,
      audience_size:numberCount(x.audience_size),sent_count:numberCount(x.sent_count),delivered_count:numberCount(x.delivered_count),failed_count:numberCount(x.failed_count)}))
  }catch{return null}
}
export async function getKpisScoped(db:Db,s:Scope,now=new Date(),existing?:{inventory:InventoryHealth;ai:AiUsage}):Promise<ExecutiveKpis>{
  const start=localStart(now),end=iso(now.getTime())
  const [today,d7,d30,c7,campaigns]=await Promise.all([
    dispenseCount(db,s,iso(start),end),dispenseCount(db,s,iso(start-6*DAY),end),dispenseCount(db,s,iso(start-29*DAY),end),
    customerCount(db,s,iso(start-6*DAY),end),
    s.branchId!==null?Promise.resolve(null):exactCount(db.from('crm_campaigns').select('id',{head:true,count:'exact'}).eq('organization_id',s.organizationId).in('status',['running','scheduled'])),
  ])
  const inventory=existing?.inventory??await getInventoryScoped(db,s,now),ai=existing?.ai??await getAiScoped(db,s,now)
  // No activity history for "active customers 30d"; points aggregation requires atomic verified SQL.
  return {dispenses_today:today,dispenses_7d:d7,dispenses_30d:d30,new_customers_7d:c7,
    active_customers_30d:null,loyalty_points_earned_30d:null,loyalty_points_redeemed_30d:null,
    campaigns_active:campaigns,ai_runs_24h:ai.runs_24h,low_stock_items:inventory.low_stock,expiring_soon_items:inventory.expiring_30d,as_of:now.toISOString()}
}
export async function getAnalyticsSnapshotScoped(db:Db,s:Scope,now=new Date()):Promise<AnalyticsSnapshot>{
  const checked=await validateAnalyticsScope(s,db)
  const inventory=await getInventoryScoped(db,s,now),ai=await getAiScoped(db,s,now)
  const kpis=await getKpisScoped(db,checked,now,{inventory,ai})
  const dispSeries=await getDispenseSeriesScoped(db,checked,14,now)
  const custSeries=await getCustomerSeriesScoped(db,s,30,now)
  const campaigns=await getCampaignsScoped(db,s)
  return {scope:s.branchId===null?'organization':'branch',asOf:now.toISOString(),kpis,dispSeries,custSeries,campaigns,inventory,ai}
}
