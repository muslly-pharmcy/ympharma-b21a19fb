import { beforeEach, describe, expect, it, vi } from 'vitest'
const { db, replies, calls } = vi.hoisted(() => {
  const replies: Record<string, unknown> = {}, calls: string[] = []
  return { replies, calls, db: { from(table: string) {
    calls.push(table)
    const chain: Record<string, unknown> = {}
    for (const method of ['select','eq','lte','order','limit']) chain[method] = () => chain
    chain.maybeSingle = () => Promise.resolve(replies[table])
    chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve(replies[table]).then(resolve)
    return chain
  }} }
})
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: db }))
import { getTool } from '@/lib/ai/tools.server'
import type { Actor } from '@/lib/session.server'
const actor = { organizationId:'org-a', branchId:null, roles:[], orgRole:'manager' } as Actor
const call=(key: string, input: Record<string, unknown>) => getTool(key)!.execute({actor},input)
const cases = [
  ['get_loyalty_balance', {customer_id:'c'}, 'crm_loyalty_accounts'],
  ['customer_loyalty_history',{customer_id:'c'},'crm_loyalty_transactions'],
  ['suggest_rewards',{customer_id:'c'},'crm_loyalty_accounts'],
  ['suggest_rewards',{customer_id:'c'},'crm_reward_catalog'],
  ['campaign_statistics',{},'crm_campaigns'],
  ['segment_preview',{segment_id:'s'},'crm_segments'],
  ['recommend_campaign',{segment_id:'s'},'crm_segments'],
  ['validate_coupon',{code:'C'},'crm_coupon_codes'],
  ['promotion_statistics',{},'crm_promotions'],
  ['promotion_statistics',{},'crm_promotion_redemptions'],
  ['suggest_promotions',{},'crm_promotions'],
] as const
describe('CRM agent read integrity', () => {
  beforeEach(() => {
    calls.length=0
    for (const table of ['crm_loyalty_transactions','crm_reward_catalog','crm_campaigns','crm_promotions','crm_promotion_redemptions']) replies[table]={data:[],error:null}
    replies.crm_loyalty_accounts={data:{points_balance:20},error:null}
    replies.crm_segments={data:{member_count:150},error:null}
    replies.crm_coupon_codes={data:null,error:null}
  })
  it.each(cases)('%s never disguises failing %s as a successful response',async (key,input,table)=>{
    replies[table]={data:null,error:{message:'fixture storage failure'}}
    expect(await call(key,input)).toMatchObject({ok:false})
  })
  it('distinguishes known missing segment/account from zero and does not recommend outreach or rewards',async()=>{
    replies.crm_segments={data:null,error:null};replies.crm_loyalty_accounts={data:null,error:null}
    expect(await call('recommend_campaign',{segment_id:'s'})).toMatchObject({ok:false})
    expect(await call('suggest_rewards',{customer_id:'c'})).toMatchObject({ok:false})
    expect(calls).not.toContain('crm_reward_catalog')
  })
  it('preserves an honest empty history, unknown coupon, and verified zero balance',async()=>{
    replies.crm_loyalty_accounts={data:{points_balance:0},error:null}
    expect(await call('customer_loyalty_history',{customer_id:'c'})).toEqual({ok:true,data:[]})
    expect(await call('validate_coupon',{code:'C'})).toMatchObject({ok:true,data:{valid:false,reason:'not_found'}})
    expect(await call('suggest_rewards',{customer_id:'c'})).toMatchObject({ok:true,data:{balance:0,suggestions:[]}})
  })
})
