import { afterEach, describe, expect, it, vi } from 'vitest'
const fixture=vi.hoisted(()=>({
  rows: [] as Array<{id:string;updated_at:string|null;is_public:boolean;status:string}>,
  calls: [] as Array<{filters:Record<string,unknown>;order:string;ascending:boolean;limit:number;cursor:string|null}>,
  failureAt: 0, countDriftAt: 0, repeatAt: 0, firstPageLimit: 500,
}))
vi.mock('@tanstack/react-router',()=>({createFileRoute:()=> (config:object)=>config}))
vi.mock('@/lib/content/drug-guides',()=>({DRUG_GUIDES:[]}))
vi.mock('@/lib/supabase-public.server',()=>({getPublicSupabase:()=>({
 from:(table:string)=>{
  if(table!=='catalog_products') throw new Error('unexpected synthetic table')
  const call={filters:{} as Record<string,unknown>,order:'',ascending:false,limit:500,cursor:null as string|null}
  const builder={
   select:()=>builder,eq:(k:string,v:unknown)=>{call.filters[k]=v;return builder},
   order:(k:string,o:{ascending:boolean})=>{call.order=k;call.ascending=o.ascending;return builder},
   limit:(n:number)=>{call.limit=n;return builder},
   gt:(k:string,v:string)=>{if(k!=='id')throw new Error('unexpected cursor');call.cursor=v;return builder},
   then:(resolve:(v:unknown)=>unknown)=>{
    fixture.calls.push({...call,filters:{...call.filters}})
    const page=fixture.calls.length
    if(page===fixture.failureAt)return Promise.resolve(resolve({data:null,error:{message:'synthetic outage'},count:null}))
    const all=fixture.rows.filter(r=>r.is_public===call.filters.is_public&&r.status===call.filters.status)
    const eligible=all.filter(r=>!call.cursor||r.id>call.cursor)
    const count=eligible.length+(page===fixture.countDriftAt?1:0)
    const data=eligible.slice(0,Math.min(call.limit,fixture.firstPageLimit)).map(({id,updated_at})=>({id,updated_at}))
    if(page===fixture.repeatAt&&data.length&&call.cursor)data[0].id=call.cursor
    return Promise.resolve(resolve({data,error:null,count}))
   }
  }
  return builder
 }
})}))
import { Route } from '@/routes/sitemap[.]xml'
const handler=(Route as unknown as {server:{handlers:{GET:()=>Promise<Response>}}}).server.handlers.GET
const uuid=(n:number)=>'00000000-0000-4000-8000-'+n.toString(16).padStart(12,'0')
function seed(n:number){
 fixture.rows=Array.from({length:n},(_,i)=>({id:uuid(i+1),updated_at:'2027-01-01T00:00:00Z',is_public:true,status:'approved'}))
 fixture.rows.push({id:uuid(n+1),updated_at:null,is_public:false,status:'approved'},{id:uuid(n+2),updated_at:null,is_public:true,status:'draft'})
}
const outbound=vi.fn(()=>{throw new Error('synthetic network denied')})
vi.stubGlobal('fetch',outbound)
afterEach(()=>{expect(outbound).not.toHaveBeenCalled();fixture.rows=[];fixture.calls=[];fixture.failureAt=0;fixture.countDriftAt=0;fixture.repeatAt=0;fixture.firstPageLimit=500;vi.clearAllMocks()})
describe('Complete public sitemap',()=>{
 it('includes all 501 eligible products exactly once and excludes nonpublic or draft rows',async()=>{
  seed(501);const response=await handler();expect(response.status).toBe(200)
  const xml=await response.text()
  const locs=[...xml.matchAll(/<loc>https:\/\/muslly\.com\/product\/([^<]+)<\/loc>/g)].map(x=>x[1])
  expect(locs).toHaveLength(501);expect(new Set(locs).size).toBe(501)
  expect(locs).not.toContain(uuid(502));expect(locs).not.toContain(uuid(503))
  expect(fixture.calls.length).toBeGreaterThan(1)
  expect(fixture.calls.every(c=>c.filters.is_public===true&&c.filters.status==='approved'&&c.order==='id'&&c.ascending)).toBe(true)
 })
 it('handles source row cap smaller than page size without losing products',async()=>{
  seed(501);fixture.firstPageLimit=200;const r=await handler();expect(r.status).toBe(200);expect((await r.text()).match(/\/product\//g)).toHaveLength(501)
 })
 it('returns non-cacheable 503 instead of a misleading successful partial sitemap on later outage',async()=>{
  seed(501);fixture.failureAt=2;const r=await handler();expect(r.status).toBe(503);expect(r.headers.get('cache-control')).toBe('no-store');expect(await r.text()).not.toContain('/product/')
 })
 it('returns 503 on first-page source failure',async()=>{
  seed(501);fixture.failureAt=1;const r=await handler();expect(r.status).toBe(503);expect(r.headers.get('retry-after')).toBe('300')
 })
 it('holds instead of publishing an inconsistent count or repeated cursor',async()=>{
  seed(501);fixture.countDriftAt=2;expect((await handler()).status).toBe(503)
  fixture.calls=[];fixture.countDriftAt=0;fixture.repeatAt=2;expect((await handler()).status).toBe(503)
 })
 it('covers a catalogue the size recorded in the audit without truncation',async()=>{
  seed(15234);const r=await handler();expect(r.status).toBe(200)
  const xml=await r.text();expect(xml.match(/\/product\//g)).toHaveLength(15234);expect(fixture.calls).toHaveLength(31)
 })
 it('requires a sitemap index rather than emitting an oversized protocol document',async()=>{
  seed(50001);const r=await handler();expect(r.status).toBe(503);expect(await r.text()).not.toContain('/product/')
 })
 it('genuine empty catalogue still produces the static sitemap',async()=>{
  seed(0);const r=await handler();expect(r.status).toBe(200);const xml=await r.text();expect(xml).toContain('https://muslly.com/shop');expect(xml).not.toContain('/product/')
 })
})
