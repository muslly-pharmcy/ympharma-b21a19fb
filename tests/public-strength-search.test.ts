import { afterEach, afterAll, describe, expect, it, vi } from 'vitest'
const state=vi.hoisted(()=>({filters:[] as Array<[string,unknown]>,conditions:[] as string[]}))
vi.mock('@tanstack/react-start',()=>({
 createServerFn:()=>{const b={validator:()=>b,middleware:()=>b,handler:(fn:unknown)=>fn};return b}
}))
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:()=>{}}))
vi.mock('@/lib/catalog-media-policy',()=>({signCatalogMedia:vi.fn()}))
vi.mock('@/lib/supabase-public.server',()=>({getPublicSupabase:()=>({
 from:(table:string)=>{
  if(table!=='catalog_products')throw new Error('unexpected synthetic table')
  const b={select:()=>b,order:()=>b,range:()=>b,eq:(k:string,v:unknown)=>{state.filters.push([k,v]);return b},or:(condition:string)=>{state.conditions.push(condition);return b},then:(resolve:(x:unknown)=>unknown)=>Promise.resolve(resolve({data:[],error:null,count:0}))}
  return b
 }
})}))
vi.mock('@/integrations/supabase/client.server',()=>{throw new Error('SYNTHETIC_ADMIN_DENIED')})
import { listProducts } from '@/lib/catalog.functions'
const outbound=vi.fn(()=>{throw new Error('SYNTHETIC_NETWORK_DENIED')})
vi.stubGlobal('fetch',outbound)
afterAll(()=>vi.unstubAllGlobals())
afterEach(()=>{expect(outbound).not.toHaveBeenCalled();state.filters=[];state.conditions=[];vi.clearAllMocks()})
const search=(q:string)=>listProducts({data:{page:1,pageSize:20,search:q}})
describe('Public catalogue search exact strength',()=>{
 it('matches the name AND independent exact strength, without substring strength widening',async()=>{
  await search('Panadol 50 mg')
  expect(state.conditions).toHaveLength(1)
  expect(state.conditions[0]).toContain('and(or(')
  expect(state.conditions[0]).toContain('name_en.ilike.%Panadol%')
  expect(state.conditions[0]).toContain('strength.ilike.50mg')
  expect(state.conditions[0]).not.toContain('strength.ilike.%50')
  expect(state.conditions[0]).not.toContain('strength.ilike.500mg')
 })
 it('normalizes Arabic decimal and digit spelling without dropping decimal precision',async()=>{
  await search('دواء ٣٫٥ ملغ')
  expect(state.conditions[0]).toContain('strength.ilike.3.5mg')
  expect(state.conditions[0]).toContain('strength.ilike.٣٫٥ ملغ')
  expect(state.conditions[0]).not.toContain('strength.ilike.35mg')
 })
 it('spaces and compact strength spellings yield identical independent filters',async()=>{
  await search('Panadol 500 mg');const first=state.conditions[0]
  state.conditions=[];await search('Panadol 500mg');expect(state.conditions[0]).toBe(first)
 })
 it('whole standard barcode input searches the barcode column exactly',async()=>{
  await search('١٢٣٤٥٦٧٨٩٠١٢٣')
  expect(state.filters).toContainEqual(['barcode','1234567890123'])
  expect(state.conditions).toHaveLength(0)
 })
 it('generic name query preserves ordinary browse and public approved gates',async()=>{
  await search('Panadol')
  expect(state.conditions[0]).toContain('generic_name.ilike.%Panadol%')
  expect(state.filters).toContainEqual(['is_public',true])
  expect(state.filters).toContainEqual(['status','approved'])
 })
 it('ambiguous comma punctuation is not interpreted as a medicinal strength',async()=>{
  await search('synthetic 3,500 mg');expect(state.conditions[0]??'').not.toContain('strength.ilike.')
 })
 it('prior Arabic IU, plain number, and separated sign make a strength ambiguous',async()=>{
  for(const q of ['synthetic 50 وحدة دولية 500mg','synthetic 50 500mg','synthetic - 5mg','synthetic − 5mg']){
   state.conditions=[];await search(q);expect(state.conditions[0]??'').not.toContain('strength.ilike.')
  }
 })
 it('multiple strength components are not converted into a simple dose match',async()=>{
  await search('synthetic 500mg/5ml')
  expect(state.conditions[0]??'').not.toContain('strength.ilike.')
 })
})
