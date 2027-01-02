import assert from 'node:assert/strict'
import { publicCatalogSearchPlan } from './public-catalog-search.ts'
const endpoint='http://omega-api:3000/catalog_products'
async function query(input){
 const plan=publicCatalogSearchPlan(input)
 assert.notEqual(plan.kind,'empty')
 const url=new URL(endpoint)
 url.searchParams.set('select','id')
 url.searchParams.set('is_public','eq.true')
 url.searchParams.set('status','eq.approved')
 url.searchParams.set('order','id.asc')
 if(plan.kind==='barcode')url.searchParams.set('barcode','eq.'+plan.value)
 else url.searchParams.set('or','('+plan.expression+')')
 const response=await fetch(url,{signal:AbortSignal.timeout(10000)})
 assert.equal(response.status,200,'PostgREST request did not succeed')
 const rows=await response.json()
 return rows.map(x=>x.id)
}
for(let i=0;i<30;i++){
 try{const r=await fetch(endpoint+'?select=id&limit=1',{signal:AbortSignal.timeout(1000)});if(r.ok)break}catch{}
 if(i===29)throw new Error('HOLD fixture API unavailable')
 await new Promise(r=>setTimeout(r,1000))
}
const cases=[
 ['FixtureStrength 50 mg',[1]],['FixtureStrength 500mg',[2]],
 ['FixtureStrength ٣٫٥ ملغ',[3]],['FixtureStrength 35mg',[4]],
 ['50mg',[1,7]],['١١١١١١١١١١١١١',[1]],
 ['SyntheticIngredient',[1,2,3,4,7]]
]
for(const [q,expected] of cases){assert.deepEqual(await query(q),expected)}
console.log('PASS native PostgREST/PostgreSQL synthetic search semantics: '+cases.length+' cases, exact source plan, no production backend')
