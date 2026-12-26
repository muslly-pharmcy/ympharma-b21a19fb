// Immediate fail-closed repair. Atomic reservation is a separately staged migration.
import type { BudgetRow } from './types'

type Period=BudgetRow['period']
type Update=Pick<BudgetRow,'consumed_tokens'|'consumed_cost_cents'|'window_start'>
type Lookup={data:unknown;error:unknown}
interface BudgetStore {
  read(orgId:string,scope:string,period:Period):Promise<Lookup>
  compareAndSet(orgId:string,row:BudgetRow,update:Update):Promise<Lookup>
}
const periods=['emergency','daily','monthly'] as const
const maxInt=2147483647
const retryLimit=4
const counter=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=maxInt
const limit=(v:unknown)=>v===null||counter(v)
export class BudgetRegistryError extends Error {
  constructor(){super('Budget registry unavailable');this.name='BudgetRegistryError'}
}
function decode(result:Lookup,orgId:string,scope:string,period:Period):BudgetRow|null {
  if(!result||result.error!==null||result.data===undefined)throw new BudgetRegistryError()
  if(result.data===null)return null
  if(typeof result.data!=='object'||Array.isArray(result.data))throw new BudgetRegistryError()
  const b=result.data as Record<string,unknown>
  if(typeof b.id!=='string'||!b.id||b.organization_id!==orgId||b.scope!==scope||b.period!==period||
     !counter(b.consumed_tokens)||!counter(b.consumed_cost_cents)||!limit(b.token_limit)||!limit(b.cost_limit_cents)||!limit(b.latency_ms_limit)||
     typeof b.is_active!=='boolean'||typeof b.window_start!=='string'||!Number.isFinite(Date.parse(b.window_start)))throw new BudgetRegistryError()
  return b as unknown as BudgetRow
}
async function adminStore():Promise<BudgetStore>{
  const {supabaseAdmin:sb}=await import('@/integrations/supabase/client.server')
  return {
    async read(orgId,scope,period){return await sb.from('air_budgets').select('*').eq('organization_id',orgId).eq('scope',scope).eq('period',period).maybeSingle()},
    async compareAndSet(orgId,row,update){
      return await sb.from('air_budgets').update(update).eq('organization_id',orgId).eq('id',row.id).eq('scope',row.scope).eq('period',row.period)
        .eq('window_start',row.window_start).eq('consumed_tokens',row.consumed_tokens).eq('consumed_cost_cents',row.consumed_cost_cents)
        .select('*').maybeSingle()
    },
  }
}
function boundary(period:Period,now:Date):string|null{
  if(period==='emergency')return null
  const start=new Date(now)
  if(period==='monthly')start.setUTCDate(1)
  start.setUTCHours(0,0,0,0)
  return start.toISOString()
}
async function updateBudget(store:BudgetStore,orgId:string,scope:string,period:Period,now:Date,delta?:{tokens:number;cost:number}):Promise<BudgetRow|null>{
  let priorId:string|null=null
  for(let attempt=0;attempt<retryLimit;attempt++){
    const row=decode(await store.read(orgId,scope,period),orgId,scope,period)
    if(!row){if(priorId!==null)throw new BudgetRegistryError();return null} // Explicit absent row until reviewed mandatory-budget rollout.
    if(priorId!==null&&priorId!==row.id)throw new BudgetRegistryError()
    priorId=row.id
    const start=boundary(period,now)
    if(Date.parse(row.window_start)>now.getTime())throw new BudgetRegistryError()
    const rotate=start!==null&&Date.parse(row.window_start)<Date.parse(start)
    if(!rotate&&!delta)return row
    const update:Update={
      window_start:rotate?start:row.window_start,
      consumed_tokens:(rotate?0:row.consumed_tokens)+(delta?.tokens??0),
      consumed_cost_cents:(rotate?0:row.consumed_cost_cents)+(delta?.cost??0),
    }
    if(!counter(update.consumed_tokens)||!counter(update.consumed_cost_cents))throw new BudgetRegistryError()
    const next=decode(await store.compareAndSet(orgId,row,update),orgId,scope,period)
    if(next){
      if(next.id!==row.id||next.consumed_tokens!==update.consumed_tokens||next.consumed_cost_cents!==update.consumed_cost_cents||Date.parse(next.window_start)!==Date.parse(update.window_start))throw new BudgetRegistryError()
      return next
    }
    // No matched row: reread the current window/counters before retrying. Never return imaginary writes.
  }
  throw new BudgetRegistryError()
}
export interface BudgetCheck {
  allowed: boolean
  deniedReason?: string
  scope: string
  budget?: BudgetRow
}
export async function checkBudgetsWithStore(store:BudgetStore,orgId:string,agentKey:string,now=new Date()):Promise<BudgetCheck>{
  try{
    for(const scope of [`agent:${agentKey}`,'global']){
      for(const period of periods){
        const b=await updateBudget(store,orgId,scope,period,now)
        if(!b||!b.is_active)continue
        if(b.token_limit!==null&&b.consumed_tokens>=b.token_limit)return {allowed:false,deniedReason:`token budget exhausted (${scope}/${period})`,scope,budget:b}
        if(b.cost_limit_cents!==null&&b.consumed_cost_cents>=b.cost_limit_cents)return {allowed:false,deniedReason:`cost budget exhausted (${scope}/${period})`,scope,budget:b}
      }
    }
    return {allowed:true,scope:'ok'}
  }catch{
    return {allowed:false,deniedReason:'Budget registry unavailable',scope:'unavailable'}
  }
}
export async function checkBudgets(orgId:string,agentKey:string):Promise<BudgetCheck>{
  try{return await checkBudgetsWithStore(await adminStore(),orgId,agentKey)}catch{return {allowed:false,deniedReason:'Budget registry unavailable',scope:'unavailable'}}
}
export async function settleBudgetsWithStore(store:BudgetStore,orgId:string,agentKey:string,tokens:number,costCents:number,now=new Date()):Promise<void>{
  if(!counter(tokens)||!counter(costCents))throw new BudgetRegistryError()
  try{
    for(const scope of [`agent:${agentKey}`,'global']){
      for(const period of ['daily','monthly'] as const)await updateBudget(store,orgId,scope,period,now,{tokens,cost:costCents})
    }
  }catch{throw new BudgetRegistryError()}
}
export async function settleBudgets(orgId:string,agentKey:string,tokens:number,costCents:number):Promise<void>{
  await settleBudgetsWithStore(await adminStore(),orgId,agentKey,tokens,costCents)
}
