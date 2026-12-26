import { describe,expect,it,vi } from 'vitest'
import { getAnalyticsSnapshotScoped,getAiScoped,getCampaignsScoped,getDispenseSeriesScoped,getInventoryScoped,validateAnalyticsScope } from '@/lib/analytics-scoped.server'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { SnapshotView } from '@/components/admin/ScopedAnalyticsView'
import type { AnalyticsSnapshot } from '@/lib/analytics-contract'
const org='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',branch='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0001'
const now=new Date('2026-12-27T00:30:00+03:00')
type Step=[string,...unknown[]]
type Query={table:string;steps:Step[]}
type Result={count:number|null;error:unknown;data?:unknown}
function setup(answer:(q:Query)=>Result=(q)=>({count:1,error:null,data:q.table==='branches'?[{id:branch}]:[]})){
 const queries:Query[]=[]
 const from=vi.fn((table:string)=>{
   const q:Query={table,steps:[]};queries.push(q)
   const builder:Record<string,unknown>={}
   for(const k of ['select','eq','gte','gt','lte','lt','in','is','order','limit','range'])builder[k]=(...args:unknown[])=>{q.steps.push([k,...args]);return builder}
   builder.then=(resolve:(r:Result)=>unknown)=>Promise.resolve(resolve(answer(q)))
   return builder
 })
 return {db:{from} as unknown as Parameters<typeof getAnalyticsSnapshotScoped>[0],queries,from}
}
const scoped={organizationId:org,branchId:branch},wide={organizationId:org,branchId:null}
const has=(q:Query,step:Step)=>q.steps.some(x=>JSON.stringify(x)===JSON.stringify(step))
describe('verified analytics scope',()=>{
 it('branch-scoped actor only reads branch-attributed sources and validates branch first',async()=>{
  const a=setup();const result=await getAnalyticsSnapshotScoped(a.db,scoped,now)
  expect(a.queries[0]?.table).toBe('branches')
  expect(a.queries.every(q=>['branches','hc_dispenses','inv_stock_batches'].includes(q.table))).toBe(true)
  expect(a.queries.filter(q=>q.table==='hc_dispenses').every(q=>has(q,['eq','organization_id',org])&&has(q,['eq','branch_id',branch])&&has(q,['is','deleted_at',null])&&has(q,['in','status',['dispensed','completed']]))).toBe(true)
  expect(a.queries.filter(q=>q.table==='inv_stock_batches').every(q=>has(q,['eq','organization_id',org])&&has(q,['eq','wh_warehouses.organization_id',org])&&has(q,['eq','wh_warehouses.branches.organization_id',org])&&has(q,['eq','wh_warehouses.branch_id',branch]))).toBe(true)
  expect(result.scope).toBe('branch');expect(result.kpis.new_customers_7d).toBeNull();expect(result.campaigns).toBeNull();expect(result.custSeries).toBeNull();expect(result.ai.runs_24h).toBeNull()
 })
 it.each([0,null])('rejects branch without one verified ownership count %s',async count=>{
  const a=setup(()=>({count,error:null}))
  await expect(getAnalyticsSnapshotScoped(a.db,scoped,now)).rejects.toThrow('نطاق الفرع غير موثّق')
  expect(a.queries).toHaveLength(1)
 })
 it('invalid branch identifier cannot widen to organization scope',async()=>{
  const a=setup();await expect(validateAnalyticsScope({organizationId:org,branchId:'bad'},a.db)).rejects.toThrow();expect(a.from).not.toHaveBeenCalled()
 })
 it('organization counts retain org filters, not capped reads, no raw AI fields',async()=>{
  const a=setup();const v=await getAnalyticsSnapshotScoped(a.db,wide,now)
  expect(v.scope).toBe('organization')
  expect(a.queries.every(q=>has(q,['eq','organization_id',org]))).toBe(true)
  expect(a.queries.filter(q=>q.table==='air_runs').every(q=>has(q,['select','id',{head:true,count:'exact'}]))).toBe(true)
  expect(a.queries.some(q=>q.table==='crm_loyalty_transactions')).toBe(false)
  expect(v.ai.tokens_24h).toBeNull();expect(v.kpis.loyalty_points_earned_30d).toBeNull()
  expect(a.queries.filter(q=>!['crm_campaigns','branches'].includes(q.table)).some(q=>q.steps.some(x=>x[0]==='limit'||x[0]==='range'))).toBe(false)
  expect(a.queries.filter(q=>q.table==='hc_dispenses').every(q=>has(q,['in','branch_id',[branch]]))).toBe(true)
 })
 it('failure/null count is unknown, exact measured zero remains zero',async()=>{
  const a=setup(q=>({count:has(q,['eq','qty_on_hand',0])?0:100,error:has(q,['eq','qty_on_hand',0])?null:{message:'private synthetic error'}}))
  const v=await getInventoryScoped(a.db,wide,now);expect(v.low_stock).toBeNull();expect(v.total_batches).toBeNull();expect(v.out_of_stock).toBe(0)
  expect(JSON.stringify(v)).not.toContain('private')
 })
 it('calculates Yemen day boundaries and excludes expired lots from upcoming count',async()=>{
  const a=setup();const rows=await getDispenseSeriesScoped(a.db,scoped,2,now)
  expect(rows?.map(x=>x.date)).toEqual(['2026-12-26','2026-12-27'])
  expect(a.queries[1]?.steps).toContainEqual(['gte','created_at','2026-12-26T21:00:00.000Z'])
  expect(a.queries[1]?.steps).toContainEqual(['lt','created_at','2026-12-26T21:30:00.000Z'])
  await getInventoryScoped(a.db,scoped,now)
  expect(a.queries.some(q=>has(q,['gte','expiry_date','2026-12-27'])&&has(q,['lte','expiry_date','2027-01-26']))).toBe(true)
 })
 it('partial series failure is not a fabricated zero row or truncated chart',async()=>{
  const a=setup(q=>({count:has(q,['gte','created_at','2026-12-26T21:00:00.000Z'])?null:1201,error:null}))
  expect(await getDispenseSeriesScoped(a.db,scoped,2,now)).toBeNull()
 })
 it('large exact counts remain large',async()=>{
  const a=setup(()=>({count:12001,error:null}))
  expect(await getDispenseSeriesScoped(a.db,scoped,1,now)).toEqual([{date:'2026-12-27',value:12001}])
 })
 it('branch lacks attribution for campaign or AI rows and makes zero requests',async()=>{
  const a=setup();expect(await getCampaignsScoped(a.db,scoped)).toBeNull()
  expect((await getAiScoped(a.db,scoped)).runs_7d).toBeNull();expect(a.from).not.toHaveBeenCalled()
 })
 it('organization cannot widen a truncated branch list',async()=>{const a=setup(q=>({count:q.table==='branches'?1001:0,error:null,data:[{id:branch}]}));await expect(getAnalyticsSnapshotScoped(a.db,wide,now)).rejects.toThrow('قائمة فروع المنشأة');expect(a.queries).toHaveLength(1)})
 it('UI distinguishes unknown from measured zero and disables unverified exports',async()=>{
  const a=setup(()=>({count:0,error:null,data:[]}));const d:AnalyticsSnapshot=await getAnalyticsSnapshotScoped(a.db,wide,now)
  d.kpis.dispenses_today=null
  const html=renderToStaticMarkup(createElement(SnapshotView,{data:d}))
  expect(html).toContain('غير متاح');expect(html).toContain('٠');expect(html).toContain('تصدير البيانات متوقف')
  expect(html).not.toContain('CSV')
 })
})
