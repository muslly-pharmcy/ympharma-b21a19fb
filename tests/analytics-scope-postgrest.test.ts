import {createClient} from '@supabase/supabase-js'
import {describe,it,expect} from 'vitest'
import {getAnalyticsSnapshotScoped,getInventoryScoped,validateAnalyticsScope} from '@/lib/analytics-scoped.server'
const org='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',branch='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0001'
const now=new Date('2026-12-27T00:30:00+03:00')
function client(){
 return createClient('http://127.0.0.1:3100','synthetic-only',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>{
  const u=new URL(String(input));if(u.origin!=='http://127.0.0.1:3100'||!u.pathname.startsWith('/rest/v1/'))throw Error('Unexpected fixture host')
  u.pathname=u.pathname.replace('/rest/v1/','/');const headers=new Headers(init?.headers);headers.delete('authorization');headers.delete('apikey')
  return fetch(u,{...init,headers})
 }}}) as unknown as Parameters<typeof getAnalyticsSnapshotScoped>[0]
}
describe.skipIf(process.env.CATALOG_FIXTURE_POSTGREST!=='1')('native PostgREST analytics exact nested scope',()=>{
 it('real embedded joins exclude foreign and inactive warehouse, branch and batch and avoid 1,000 row cap',async()=>{
  const v=await getInventoryScoped(client(),{organizationId:org,branchId:branch},now)
  expect(v).toEqual({low_stock:1202,expiring_30d:1201,expiring_90d:1201,total_batches:1203,out_of_stock:1})
  const wide=await getInventoryScoped(client(),{organizationId:org,branchId:null},now)
  expect(wide).toEqual({low_stock:1203,expiring_30d:1202,expiring_90d:1202,total_batches:1204,out_of_stock:1})
 })
 it('scope denial for foreign branch; exact actual daily count, no CRM/AI spill for branch',async()=>{
  const db=client();await expect(validateAnalyticsScope({organizationId:org,branchId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0001'},db)).rejects.toThrow()
  const r=await getAnalyticsSnapshotScoped(db,{organizationId:org,branchId:branch},now)
  expect(r.kpis.dispenses_today).toBe(1101);expect(r.dispSeries?.at(-1)).toEqual({date:'2026-12-27',value:1101})
  expect(r.kpis.new_customers_7d).toBeNull();expect(r.campaigns).toBeNull();expect(r.ai.runs_24h).toBeNull()
 })
 it('org-wide legitimate counts, no unsafe inferred costs or tokens',async()=>{
  const r=await getAnalyticsSnapshotScoped(client(),{organizationId:org,branchId:null},now)
  expect(r.kpis.dispenses_today).toBe(1102);expect(r.kpis.new_customers_7d).toBe(1)
  expect(r.campaigns?.map(c=>c.id)).toEqual(['a']);expect(r.ai.runs_24h).toBe(1)
  expect(r.ai.tokens_24h).toBeNull();expect(r.kpis.loyalty_points_earned_30d).toBeNull()
 })
})
