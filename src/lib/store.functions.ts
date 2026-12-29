// Legacy authenticated store is an identity-only compatibility boundary.
// Never infer sellable availability, prices or private suppliers from store_products.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { publicCatalogProductSchema } from '@/domain/catalog/schemas'
import { publicCatalogSearchTerms } from '@/lib/public-catalog-search'

const identitySchema = publicCatalogProductSchema.pick({
  id:true, name_ar:true, name_en:true, store_code:true, barcode:true, brand:true,
  pack_unit:true, strength:true, dosage_form:true, image_url:true, requires_prescription:true,
  status:true, is_public:true,
})
type Identity = z.infer<typeof identitySchema>
const IDENTITY_FIELDS='id,name_ar,name_en,store_code,barcode,brand,pack_unit,strength,dosage_form,image_url,requires_prescription,status,is_public'
const HOLD='السعر والتوفر والمورد بحاجة إلى تأكيد من الصيدلية'
const UNAVAILABLE='تعذّر التحقق من بيانات الصنف'

export interface StoreProductRow {
  id: string | null
  store_code: string | null
  barcode: string | null
  name: string | null
  name_ar: string | null
  name_en: string | null
  brand: string | null
  supplier_name_text: null
  pack_unit: string | null
  strength: string | null
  dosage_form: string | null
  price: null
  stock_balance: null
  image_url: string | null
  requires_prescription: boolean | null
}
function project(row:Identity):StoreProductRow {
  return {id:row.id,store_code:row.store_code,barcode:row.barcode,
    name:row.name_ar,name_ar:row.name_ar,name_en:row.name_en,brand:row.brand,
    supplier_name_text:null,pack_unit:row.pack_unit,strength:row.strength,dosage_form:row.dosage_form,
    price:null,stock_balance:null,image_url:row.image_url,requires_prescription:row.requires_prescription}
}
async function privateNoStore() {
  const {setResponseHeader}=await import('@tanstack/react-start/server')
  setResponseHeader('Cache-Control','private, no-store')
}
const searchInput=z.object({
  query:z.string().trim().max(120).optional(),
  supplier:z.string().trim().max(120).optional(),
  sort:z.enum(['name_asc','name_desc','price_asc','price_desc','stock_desc']).default('name_asc'),
  page:z.number().int().min(1).max(100_000).default(1),
  limit:z.number().int().min(1).max(60).default(20),
})
export const searchStoreProducts=createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .validator((raw:unknown)=>searchInput.parse(raw??{}))
  .handler(async ({data})=>{
    await privateNoStore()
    if(data.supplier||!['name_asc','name_desc'].includes(data.sort))throw new Error(HOLD)
    const from=(data.page-1)*data.limit,to=from+data.limit-1
    const terms=data.query?publicCatalogSearchTerms(data.query):[]
    if(data.query&&!terms.length)return {items:[],total:0,page:data.page,limit:data.limit,hasMore:false,nextPage:null}
    const {getPublicSupabase}=await import('./supabase-public.server')
    const sb=getPublicSupabase()
    let q=sb.from('catalog_products').select(IDENTITY_FIELDS,{count:'exact'})
      .eq('is_public',true).eq('status','approved')
      .order('name_ar',{ascending:data.sort==='name_asc'}).order('id',{ascending:true}).range(from,to)
    if(terms.length)q=q.or(terms.flatMap(term=>['name_ar','name_en','brand','barcode','store_code'].map(field=>field+'.ilike.%'+term+'%')).join(','))
    const {data:rows,count,error}=await q
    if(error||!Array.isArray(rows)||typeof count!=='number'||!Number.isSafeInteger(count)||count<0||
      rows.length!==Math.min(data.limit,Math.max(0,count-from)))throw new Error(UNAVAILABLE)
    const items:StoreProductRow[]=[];const seen=new Set<string>()
    for(const row of rows){
      const parsed=identitySchema.safeParse(row)
      if(!parsed.success||seen.has(parsed.data.id))throw new Error(UNAVAILABLE)
      seen.add(parsed.data.id);items.push(project(parsed.data))
    }
    const more=from+items.length<count
    return {items,total:count,page:data.page,limit:data.limit,hasMore:more,nextPage:more?data.page+1:null}
  })
export const getStoreProductByCode=createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .validator((raw:unknown)=>z.object({code:z.string().min(1).max(80)}).parse(raw))
  .handler(async ({data}):Promise<StoreProductRow|null>=>{
    await privateNoStore()
    const {getPublicSupabase}=await import('./supabase-public.server')
    const {data:rows,error}=await getPublicSupabase().from('catalog_products').select(IDENTITY_FIELDS)
      .eq('is_public',true).eq('status','approved').eq('store_code',data.code).limit(2)
    if(error||!Array.isArray(rows)||rows.length>1)throw new Error(UNAVAILABLE)
    if(rows.length===0)return null
    const parsed=identitySchema.safeParse(rows[0])
    if(!parsed.success||parsed.data.store_code!==data.code)throw new Error(UNAVAILABLE)
    return project(parsed.data)
  })
export const getUniqueSuppliers=createServerFn({method:'GET'})
  .middleware([requireSupabaseAuth])
  .handler(async ():Promise<string[]>=>{
    await privateNoStore()
    throw new Error(HOLD)
  })
