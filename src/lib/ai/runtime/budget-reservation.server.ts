// Staged service-only adapter. Do not enable in the kernel before reviewed budget configuration,
// verified provider-specific maximum reservations, and the matching migration in staging.
type Result={data:unknown;error:unknown}
type RPC=(name:'air_budget_reserve_v3'|'air_budget_finish_v3',args:Record<string,unknown>)=>PromiseLike<Result>
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x)
const count=(x:unknown,max=2147483647):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0&&x<=max
const fail=()=>{throw new Error('AIR budget reservation not confirmed')}
const ownRecord=(value:unknown,keys:readonly string[]):Record<string,unknown>=>{
 try {
  if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value))||Reflect.ownKeys(value).length!==keys.length)return fail()
  const ds=Object.getOwnPropertyDescriptors(value)
  const out:Record<string,unknown>=Object.create(null)
  for(const key of keys){const d=ds[key];if(!d||!d.enumerable||!Object.prototype.hasOwnProperty.call(d,'value'))return fail();out[key]=d.value}
  return out
 }catch{return fail()}
}
const record=(v:Result,keys:readonly string[]):Record<string,unknown>=>{
 // Supabase may attach transport metadata to its envelope; only the required
 // own data and error descriptors are trusted, not their prototype or getters.
 try{
  const d=Object.getOwnPropertyDescriptors(v)
  if(!d.error||d.error.value!==null||!d.data||!Object.prototype.hasOwnProperty.call(d.data,'value'))return fail()
  return ownRecord(d.data.value,keys)
 }catch{return fail()}
}
const reserveKeys=['contract_version','reserved','replay','id','org','agent','tokens','cost_cents','windows'] as const
const finishKeys=['contract_version','finished','replay','id','org','agent','reserved_tokens','reserved_cost_cents','actual_tokens','actual_cost_cents','usage_known','state','same_window_rows'] as const
export type ReservedBudget={id:string;orgId:string;agentKey:string;tokens:number;costCents:number}
type Usage={known:true;tokens:number;costCents:number}|{known:false}
export function createBudgetReservationClient(rpc:RPC){
 return {
  async reserve({id,orgId,agentKey,tokens,costCents}:ReservedBudget):Promise<ReservedBudget>{
   if(!uuid(id)||!uuid(orgId)||typeof agentKey!=='string'||!/^[a-z0-9_-]{1,100}$/.test(agentKey)||!count(tokens,10000000)||tokens===0||!count(costCents,100000000)||costCents===0)return fail()
   try{
    const r=record(await rpc('air_budget_reserve_v3',{p_id:id,p_org:orgId,p_agent:agentKey,p_tokens:tokens,p_cost:costCents}),reserveKeys)
    // Idempotent transport replay is still NOT authorization to make a second paid provider call.
    if(r.contract_version!==3||r.id!==id||r.org!==orgId||r.agent!==agentKey||r.tokens!==tokens||r.cost_cents!==costCents||r.reserved!==true||r.replay!==false||!count(r.windows,6)||r.windows<4)return fail()
    return Object.freeze({id,orgId,agentKey,tokens,costCents})
   }catch{return fail()}
  },
  async finish(hold:ReservedBudget,usage:Usage):Promise<'settled'|'uncertain'|'overrun'>{
   const {id,orgId,agentKey,tokens:reservedTokens,costCents:reservedCost}=hold
   const known=usage?.known
   const actualTokens=known?usage.tokens:null
   const actualCost=known?usage.costCents:null
   if(!uuid(id)||!uuid(orgId)||typeof agentKey!=='string'||!/^[a-z0-9_-]{1,100}$/.test(agentKey)||!count(reservedTokens,10000000)||reservedTokens===0||!count(reservedCost,100000000)||reservedCost===0||typeof known!=='boolean'||known&&(!count(actualTokens)||!count(actualCost)))return fail()
   try{
    const r=record(await rpc('air_budget_finish_v3',{p_id:id,p_org:orgId,p_agent:agentKey,p_reserved_tokens:reservedTokens,p_reserved_cost:reservedCost,p_tokens:actualTokens,p_cost:actualCost,p_usage_known:known}),finishKeys)
    const expected=known&&typeof actualTokens==='number'&&typeof actualCost==='number'?(actualTokens>reservedTokens||actualCost>reservedCost?'overrun':'settled'):'uncertain'
    if(r.contract_version!==3||r.finished!==true||typeof r.replay!=='boolean'||r.id!==id||r.org!==orgId||r.agent!==agentKey||r.reserved_tokens!==reservedTokens||r.reserved_cost_cents!==reservedCost||r.actual_tokens!==actualTokens||r.actual_cost_cents!==actualCost||r.usage_known!==known||r.state!==expected||(r.replay?r.same_window_rows!==null:!count(r.same_window_rows,6)))return fail()
    return expected
   }catch{return fail()}
  }
 }
}

// Staged orchestration only. A trusted adapter supplies reviewed per-provider
// ceilings and actual authenticated usage; no arithmetic guesses or browser
// data may be used. This helper does not activate a model or a migration.
export async function runReservedProviderCall<T>(
  reservations: ReturnType<typeof createBudgetReservationClient>,
  request: ReservedBudget,
  invoke: () => Promise<{ output: T; usage: unknown }>,
): Promise<{ output: T; state: 'settled' }> {
  const hold = await reservations.reserve(request)
  let response: { output: T; usage: unknown } | undefined
  try {
    response = await invoke()
  } catch {
    // A timeout can still have consumed billable usage. Hold funds unless an
    // authenticated provider reconciliation later proves the exact amount.
    await reservations.finish(hold, { known: false })
    throw new Error('AIR provider outcome unconfirmed')
  }
  let usage: Usage = { known: false }
  let output: T | undefined
  let hasOutput = false
  try {
    if (response && typeof response === 'object') {
      const props = Object.getOwnPropertyDescriptors(response)
      usage = decodeProviderUsage(props.usage?.value)
      if (props.output && Object.prototype.hasOwnProperty.call(props.output, 'value')) {
        output = props.output.value
        hasOutput = true
      }
    }
  } catch { usage = { known: false }; hasOutput = false }
  const state = await reservations.finish(hold, usage)
  if (state !== 'settled' || !usage.known || !hasOutput)
    throw new Error('AIR provider settlement requires review')
  return { output: output as T, state }
}

function decodeProviderUsage(value: unknown): Usage {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { known: false }
  try {
    const own = Object.getOwnPropertyDescriptors(value)
    const known = own.known?.value
    const tokens = own.tokens?.value
    const costCents = own.costCents?.value
    if (known === true && count(tokens) && count(costCents) && Reflect.ownKeys(value).length === 3)
      return { known: true, tokens, costCents }
  } catch { /* uncertainty is never converted into a zero receipt */ }
  return { known: false }
}
