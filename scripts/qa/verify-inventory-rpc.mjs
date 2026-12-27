import {createHmac} from 'node:crypto'
import assert from 'node:assert/strict'
assert.equal(process.env.INVENTORY_RPC_FIXTURE,'1')
const secret=process.env.INVENTORY_FIXTURE_JWT
assert(secret&&secret.length>=32)
const base='http://127.0.0.1:3112',enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
const payload=enc({alg:'HS256',typ:'JWT'})+'.'+enc({role:'service_role',exp:Math.floor(Date.now()/1000)+120})
const token=payload+'.'+createHmac('sha256',secret).update(payload).digest('base64url')
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const scope={p_actor_user:id(3),p_organization:id(1),p_branch:id(8)}
const call=async(fn,args,authorized=true)=>{
 const r=await fetch(base+'/rpc/'+fn,{method:'POST',headers:{'content-type':'application/json',...(authorized?{authorization:'Bearer '+token}:{})},body:JSON.stringify(args)})
 return {ok:r.ok,status:r.status,body:await r.json()}
}
let checks=0
const eq=(a,b)=>{assert.deepEqual(a,b);checks++}
const roll=(product,threshold=null,scopeOverride={},authorized=true)=>call('ai_stock_rollup_v1',{...scope,...scopeOverride,p_product:product,p_threshold:threshold},authorized)
const search=(query,scopeOverride={},opts={},authorized=true)=>call('ai_scoped_catalog_search_v1',{...scope,...scopeOverride,p_query:query,p_code:null,p_supplier:null,p_limit:50,...opts},authorized)
async function ok(p){const r=await p;assert(r.ok,'Fixture RPC error HTTP '+r.status+' code '+r.body?.code);return r.body}
const whole=await ok(roll(id(20)))
eq(whole,{mode:'product',product_id:id(20),tracked_batch_count:100000,total_on_hand:'12500.000'})
eq((await ok(roll(id(20),null,{p_actor_user:id(4),p_branch:null}))).total_on_hand,'12505.000')
eq((await ok(roll(id(23)))).total_on_hand,'0.000')
eq((await ok(roll(id(24)))).total_on_hand,null)
eq((await ok(roll(id(22)))).total_on_hand,null)
eq((await ok(roll(id(21)))).total_on_hand,'3.000')
eq((await ok(roll(null,'1.000'))).total_matching,15001)
const preview=await ok(search('bulk product'))
eq(preview.total_matching,15000);eq(preview.returned_count,50);eq(preview.truncated,true);eq(new Set(preview.items.map(x=>x.id)).size,50)
const items=(await ok(search('fixture'))).items
eq(items.map(x=>x.id).sort(),[id(20),id(21),id(23)].sort())
const shared=items.find(x=>x.id===id(21));eq(shared.identity_scope,'approved_public_local_stock_record');eq([shared.brand,shared.generic_name,shared.store_code,shared.supplier_name_text],[null,null,null,null])
eq((await ok(search('private supplier'))).total_matching,0)
eq((await ok(search(null,{}, {p_code:'private-code'}))).total_matching,0)
for(const s of [{p_branch:null},{p_branch:id(9)},{p_organization:id(2)},{p_actor_user:id(5)}]){
 eq((await search('fixture',s)).ok,false);eq((await roll(id(20),null,s)).ok,false)
}
eq((await search('fixture',{}, {},false)).ok,false);eq((await roll(id(20),null,{},false)).ok,false)

const previewCall=(p_product,p_as_of,p_days,p_limit=50,scopeOverride={},authorized=true)=>call('ai_scoped_stock_preview_v1',{...scope,...scopeOverride,p_product,p_as_of,p_days,p_limit},authorized)
const scopedBatches=await ok(previewCall(id(20),null,null,20))
eq(scopedBatches.total_batches,100000);eq(scopedBatches.returned_count,20);eq(scopedBatches.on_hand_not_sellable,true)
eq((await ok(previewCall(id(22),null,null,20))).total_batches,0)
const today=new Date().toISOString().slice(0,10)
const expiring=await ok(previewCall(null,today,60))
eq(expiring.total_batches,115001);eq(expiring.returned_count,50)
eq(expiring.items.every(r=>r.product_id!==id(22)),true)
eq((await previewCall(id(20),null,null,20,{p_branch:id(9)})).ok,false)
eq((await previewCall(id(20),null,null,20,{},false)).ok,false)

const ownerScope={p_actor_user:id(4),p_branch:null}
eq((await ok(roll(id(25),null,ownerScope))).total_on_hand,null)
eq((await ok(roll(id(26),null,ownerScope))).total_on_hand,'13.000')
eq((await ok(roll(id(26)))).total_on_hand,null)
eq((await ok(search('corrupt-only',ownerScope))).total_matching,0)
eq((await ok(search('central shared',ownerScope))).total_matching,1)
eq((await ok(previewCall(id(20),null,null,20,ownerScope))).total_batches,100001)
eq((await ok(previewCall(id(25),null,null,20,ownerScope))).total_batches,0)
eq((await ok(previewCall(id(26),null,null,20,ownerScope))).total_batches,1)
console.log(JSON.stringify({synthetic:true,production_touched:false,actual_postgrest_http:true,checks,stock_rows:115008,catalog_products:15007,native_exact_total:'12500.000',distinct_catalog_preview:50,public_identity_scoped:true,branch_relationship_guard:true}))

