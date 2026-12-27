import { beforeEach, describe, expect, it, vi } from 'vitest'
const { db, replies, queries, branchReplies } = vi.hoisted(()=>{
 const replies:Record<string, {data:unknown; count:unknown;error:unknown}>={}
 const branchReplies: Array<{data:unknown;count:unknown;error:unknown}>=[]
 const queries:Record<string,{select:unknown[]; eq:unknown[][]; in:unknown[][]; limit:unknown[]; or:unknown[][]; is:unknown[][]; order:unknown[][]}>={}
 const db={from:(table:string)=>{
  const q={select:[],eq:[],in:[],limit:[],or:[],is:[],order:[]} as {select:unknown[];eq:unknown[][];in:unknown[][];limit:unknown[]; or:unknown[][]; is:unknown[][]; order:unknown[][]};queries[table]=q
  const chain={select:(...a:unknown[])=>{q.select=a;return chain},eq:(...a:unknown[])=>{q.eq.push(a);return chain},in:(...a:unknown[])=>{q.in.push(a);return chain},limit:(...a:unknown[])=>{q.limit=a;return chain},or:(...a:unknown[])=>{q.or.push(a);return chain},is:(...a:unknown[])=>{q.is.push(a);return chain},order:(...a:unknown[])=>{q.order.push(a);return chain},then:(resolve:(x:unknown)=>unknown)=>Promise.resolve(table==='branches'&&branchReplies.length?branchReplies.shift():replies[table]).then(resolve)}
  return chain
 }}
 return {db,replies,queries,branchReplies}
})
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:db}))
import { getTool } from '../src/lib/ai/tools.server'
import type { Actor } from '../src/lib/session.server'
const actor={organizationId:'org',branchId:null,roles:[],orgRole:'manager'} as Actor
const tables=['purchase_orders','hc_prescriptions','insv2_claims']
describe('executive snapshot actual counts and errors',()=>{
 beforeEach(()=>{branchReplies.length=0;for(const [i,table] of tables.entries())replies[table]={data:[],count:150+i,error:null};replies.branches={data:[{id:'a-one'},{id:'a-two'}],count:2,error:null}})
 it('requires the relevant existing operational read permissions',async()=>{
  expect(await getTool('ops_snapshot')!.execute({actor:{...actor,orgRole:'customer'}},{})).toEqual({ok:false,error:'Operational snapshot permission required'})
 })
 it('uses exact count instead of limited row length for every source',async()=>{
  const result=await getTool('ops_snapshot')!.execute({actor},{})
  expect(result).toEqual({ok:true,data:{open_purchase_orders:150,active_prescriptions:151,pending_claims:152}})
  expect(queries.purchase_orders.select[0]).toContain('wh_warehouses!inner')
  expect(queries.purchase_orders.eq).toContainEqual(['wh_warehouses.organization_id','org'])
  expect(queries.purchase_orders.or).toEqual([['branch_id.is.null,branch_id.in.(a-one,a-two)',{referencedTable:'wh_warehouses'}]])
  for(const table of ['hc_prescriptions','insv2_claims'])expect(queries[table].or).toEqual([['branch_id.is.null,branch_id.in.(a-one,a-two)']])
  expect(queries.purchase_orders.in).toEqual([['status',['draft','submitted','approved']]])
  expect(queries.hc_prescriptions.in).toEqual([['status',['submitted','validated','approved']]])
  expect(queries.insv2_claims.in).toEqual([['status',['submitted','in_review']]])
  for(const table of tables){expect(queries[table].select[1]).toEqual({count:'exact',head:true});expect(queries[table].limit).toEqual([]);expect(queries[table].eq).toContainEqual(['organization_id','org'])}
 })
 it('does not fabricate zero on unavailable or malformed counts',async()=>{
  for(const bad of [{data:null,count:null,error:{message:'missing'}},{data:null,count:null,error:null},{data:null,count:-1,error:null},{data:null,count:'5',error:null}]){
   replies.hc_prescriptions=bad
   expect(await getTool('ops_snapshot')!.execute({actor},{})).toEqual({ok:false,error:'Operational snapshot unavailable'})
  }
 })
 it('filters all three sources by branch with a tenant-checked warehouse join',async()=>{
  replies.branches={data:[{id:'branch'}],count:1,error:null}
  expect((await getTool('ops_snapshot')!.execute({actor:{...actor,branchId:'branch'}},{})).ok).toBe(true)
  expect(queries.purchase_orders.select[0]).toContain('wh_warehouses!inner')
  expect(queries.purchase_orders.eq).toContainEqual(['wh_warehouses.organization_id','org'])
  expect(queries.purchase_orders.eq).toContainEqual(['wh_warehouses.branch_id','branch'])
  for(const table of ['hc_prescriptions','insv2_claims'])expect(queries[table].eq).toContainEqual(['branch_id','branch'])
 })
 it('refuses truncated, foreign and malformed branch scopes',async()=>{
  for(const bad of [{data:[{id:'one'}],count:2,error:null},{data:[{id:'a),evil'}],count:1,error:null},{data:[{id:'x'},{id:'x'}],count:2,error:null},{data:null,count:null,error:{message:'unavailable'}}]){replies.branches=bad;expect(await getTool('ops_snapshot')!.execute({actor},{})).toEqual({ok:false,error:'Operational snapshot unavailable'})}
  replies.branches={data:[],count:0,error:null};expect(await getTool('ops_snapshot')!.execute({actor:{...actor,branchId:'missing'}},{})).toEqual({ok:false,error:'Operational snapshot unavailable'})
 })
 it('counts only null branch records if organization has no branches',async()=>{
  replies.branches={data:[],count:0,error:null};expect((await getTool('ops_snapshot')!.execute({actor},{})).ok).toBe(true);expect(queries.purchase_orders.is).toEqual([['wh_warehouses.branch_id',null]]);for(const t of ['hc_prescriptions','insv2_claims'])expect(queries[t].is).toEqual([['branch_id',null]])
 })
 it('fails closed when branch scope changes during reads',async()=>{
   branchReplies.push({data:[{id:'a-one'}],count:1,error:null},{data:[],count:0,error:null});expect(await getTool('ops_snapshot')!.execute({actor},{})).toEqual({ok:false,error:'Operational snapshot unavailable'})
 })

})
