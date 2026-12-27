import { beforeEach, describe, expect, it, vi } from 'vitest'
const { db, replies, calls } = vi.hoisted(() => {
  const replies: Record<string, unknown> = {}
  const calls: Array<[string,string,unknown[]]> = []
  const db = { from: (table: string) => {
    const chain: Record<string, unknown> = {}
    for (const method of ['select','eq','gt','gte','not','lte','order','limit','or','ilike']) {
      chain[method] = (...args: unknown[]) => { calls.push([table,method,args]); return chain }
    }
    chain.maybeSingle = () => Promise.resolve(replies[table])
    chain.then = (resolve: (value: unknown)=>unknown) => Promise.resolve(replies[table]).then(resolve)
    return chain
  }}
  return { db, replies, calls }
})
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: db }))
import { getTool } from '@/lib/ai/tools.server'
import type { Actor } from '@/lib/session.server'
const actor = { organizationId: 'org-a', branchId: 'branch-a', roles: [], orgRole: 'pharmacist' } as Actor
const execute = (key: string, input: Record<string,unknown>) => getTool(key)!.execute({actor},input)
const batch = { product_id:'p', warehouse_id:'w', qty_on_hand:2, qty_reserved:1, expiry_date:'2027-01-01', batch_no:'b', id:'i' }
const bounded = () => {
  expect(calls.some(([t,m,a])=>t==='inv_stock_batches' && m==='select' && String(a[0]).includes('wh_warehouses!inner'))).toBe(true)
  expect(calls).toContainEqual(['inv_stock_batches','eq',['organization_id','org-a']])
  expect(calls).toContainEqual(['inv_stock_batches','eq',['wh_warehouses.organization_id','org-a']])
  expect(calls).toContainEqual(['inv_stock_batches','eq',['wh_warehouses.branches.organization_id','org-a']])
  expect(calls).toContainEqual(['inv_stock_batches','or',['branch_id.is.null,branches.not.is.null',{referencedTable:'wh_warehouses'}]])
  expect(calls).toContainEqual(['inv_stock_batches','or',['organization_id.eq.org-a,and(status.eq.approved,is_public.eq.true)',{referencedTable:'catalog_products'}]])
  expect(calls).toContainEqual(['inv_stock_batches','eq',['wh_warehouses.branch_id','branch-a']])
}
describe('AI inventory data is bounded and never presented as false stock',()=>{
  beforeEach(()=>{
    calls.length=0
    replies.catalog_products={data:{name_ar:'synthetic'},error:null}
    replies.store_products={data:[],error:null}
    replies.inv_stock_batches={data:[batch],count:1,error:null}
  })
  it('binds catalog records to the authorized org and stock to the verified warehouse scope',async()=>{
    expect(await execute('store_query',{productId:'p'})).toMatchObject({ok:true,data:{stock_total:2}})
    expect(calls).toContainEqual(['catalog_products','eq',['organization_id','org-a']])
    bounded()
  })
  it('fails closed rather than reporting zero for failed or truncated stock totals',async()=>{
    for(const bad of [{data:null,count:null,error:{message:'failed'}},{data:[batch],count:2,error:null},{data:[],count:null,error:null},{data:[{...batch,qty_on_hand:null}],count:1,error:null}]){
      replies.inv_stock_batches=bad
      expect(await execute('store_query',{productId:'p'})).toMatchObject({ok:false})
    }
  })
  it('preserves exact thousandth quantity sums and rejects invalid fractional precision',async()=>{
    replies.inv_stock_batches={data:[{...batch,qty_on_hand:0.1},{...batch,qty_on_hand:'0.200'}],count:2,error:null}
    expect(await execute('store_query',{productId:'p'})).toMatchObject({ok:true,data:{stock_total:0.3}})
    expect(await execute('list_low_stock',{threshold:0.3})).toMatchObject({ok:true,data:{items:[{product_id:'p',total_on_hand:0.3}]}})
    replies.inv_stock_batches={data:[{...batch,qty_on_hand:0.0001}],count:1,error:null}
    expect(await execute('store_query',{productId:'p'})).toMatchObject({ok:false})
  })
  it('does not treat partial low-stock batch lists as complete',async()=>{
    expect(await execute('list_low_stock',{threshold:10})).toMatchObject({ok:true,data:{tracked_only:true}})
    bounded()
    replies.inv_stock_batches={data:[batch],count:1010,error:null}
    expect(await execute('list_low_stock',{threshold:10})).toMatchObject({ok:false})
  })
  it('labels limited batch previews explicitly and applies scope',async()=>{
    replies.inv_stock_batches={data:[batch],count:21,error:null}
    expect(await execute('get_product_stock',{product_id:'p'})).toMatchObject({ok:true,data:{total_batches:21,returned_count:1,truncated:true}})
    bounded()
  })
  it('labels expiry results partial and excludes already expired stock',async()=>{
    replies.inv_stock_batches={data:[batch],count:55,error:null}
    expect(await execute('list_expiring_soon',{days:60})).toMatchObject({ok:true,data:{total_batches:55,truncated:true}})
    bounded()
    expect(calls.some(([t,m,a])=>t==='inv_stock_batches'&&m==='gte'&&a[0]==='expiry_date')).toBe(true)
  })
  it('rejects callers without the actual inventory and catalog permissions before any privileged query',async()=>{
    for(const [key,input] of [['search_products',{query:'synthetic'}],['store_query',{productId:'p'}],['get_product_stock',{product_id:'p'}],['list_low_stock',{}],['list_expiring_soon',{}]] as const){
      expect(await getTool(key)!.execute({actor:{...actor,orgRole:'customer'}},input)).toMatchObject({ok:false})
      expect(calls).toHaveLength(0)
    }
  })
  it('never requests the legacy incorrect aggregate even for org-wide staff',async()=>{
    expect(await getTool('search_products')!.execute({actor:{...actor,branchId:null}},{query:'synthetic'})).toMatchObject({ok:true})
    expect(String(calls.find(([t,m])=>t==='store_products'&&m==='select')?.[2][0])).not.toContain('stock_balance')
  })
  it('distinguishes no tracked batches from an actual observed zero quantity',async()=>{
    replies.inv_stock_batches={data:[],count:0,error:null}
    expect(await execute('store_query',{productId:'p'})).toMatchObject({ok:true,data:{stock_total:null,tracked_batch_count:0}})
    replies.inv_stock_batches={data:[{...batch,qty_on_hand:0}],count:1,error:null}
    expect(await execute('store_query',{productId:'p'})).toMatchObject({ok:true,data:{stock_total:0,tracked_batch_count:1}})
  })
  it('rejects malformed numerical filters rather than returning a misleading empty set',async()=>{
    expect(await execute('list_low_stock',{threshold:'invalid'})).toMatchObject({ok:false})
    expect(await execute('list_expiring_soon',{days:'invalid'})).toMatchObject({ok:false})
    expect(calls).toHaveLength(0)
  })
  it('does not give scoped staff the whole organization stock aggregation via search',async()=>{
    expect(await execute('search_products',{query:'synthetic'})).toMatchObject({ok:false})
    expect(calls).toHaveLength(0)
  })
})

