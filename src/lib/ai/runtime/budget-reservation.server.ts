// Staged service-only adapter. Do not enable in the kernel before reviewed budget configuration,
// verified provider-specific maximum reservations, and the matching migration in staging.
type Result={data:unknown;error:unknown}
type RPC=(name:'air_budget_reserve_v2'|'air_budget_finish_v2',args:Record<string,unknown>)=>PromiseLike<Result>
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x)
const count=(x:unknown,max=2147483647):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0&&x<=max
const fail=()=>{throw new Error('AIR budget reservation not confirmed')}
const record=(v:Result):Record<string,unknown>=>{
 if(!v||v.error!==null||!v.data||typeof v.data!=='object'||Array.isArray(v.data))return fail()
 return v.data as Record<string,unknown>
}
export type ReservedBudget={id:string;orgId:string;agentKey:string;tokens:number;costCents:number}
type Usage={known:true;tokens:number;costCents:number}|{known:false}
export function createBudgetReservationClient(rpc:RPC){
 return {
  async reserve({id,orgId,agentKey,tokens,costCents}:ReservedBudget):Promise<ReservedBudget>{
   if(!uuid(id)||!uuid(orgId)||typeof agentKey!=='string'||!/^[a-z0-9_-]{1,100}$/.test(agentKey)||!count(tokens,10000000)||tokens===0||!count(costCents,100000000)||costCents===0)return fail()
   try{
    const r=record(await rpc('air_budget_reserve_v2',{p_id:id,p_org:orgId,p_agent:agentKey,p_tokens:tokens,p_cost:costCents}))
    // Idempotent transport replay is still NOT authorization to make a second paid provider call.
    if(r.id!==id||r.reserved!==true||r.replay!==false||!count(r.windows,6)||r.windows<4)return fail()
    return {id,orgId,agentKey,tokens,costCents}
   }catch{return fail()}
  },
  async finish(hold:ReservedBudget,usage:Usage):Promise<'settled'|'uncertain'|'overrun'>{
   if(!uuid(hold.id)||!uuid(hold.orgId)||!usage||typeof usage.known!=='boolean'||usage.known&&(!count(usage.tokens)||!count(usage.costCents)))return fail()
   try{
    const r=record(await rpc('air_budget_finish_v2',{p_id:hold.id,p_org:hold.orgId,p_tokens:usage.known?usage.tokens:null,p_cost:usage.known?usage.costCents:null,p_usage_known:usage.known}))
    const expected=usage.known?(usage.tokens>hold.tokens||usage.costCents>hold.costCents?'overrun':'settled'):'uncertain'
    if(r.finished!==true||typeof r.replay!=='boolean'||r.state!==expected)return fail()
    return expected
   }catch{return fail()}
  }
 }
}
