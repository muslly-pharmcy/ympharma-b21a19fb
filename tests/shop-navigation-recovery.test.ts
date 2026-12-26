import {describe,expect,it,vi} from 'vitest'
import {parseShopSearch,shopPageCount,shopPageSeo,MAX_PUBLIC_CATALOG_PAGE} from '@/lib/shop-navigation'
import {readPublicCatalogPage} from '@/lib/public-catalog-page'
describe('public catalogue navigation recovery',()=>{
 it.each([0,-1,'abc','0','-1','2.5',{},['2'],Infinity,10001,1e15])('recovers invalid/outlandish page %s to first page',v=>expect(parseShopSearch({q:'أسبرين 100',page:v})).toEqual({q:'أسبرين 100'}))
 it('overrides raw malformed keys when the router merges raw and validated search',()=>{
  const raw={page:0,q:['bad'],cat:'bad'};const validated={...raw,...parseShopSearch(raw)}
  expect(validated).toStrictEqual({page:undefined,q:undefined,cat:undefined,invalidFilter:true})
 })
 it('keeps valid page, query strength and category exactly',()=>{
  const cat='00000000-0000-4000-8000-000000000123';expect(parseShopSearch({q:'  أسبرين 100 مجم  ',cat,page:'3'})).toEqual({q:'أسبرين 100 مجم',cat,page:3})
 })
 it('keeps numeric barcodes and leading zeros in string barcodes',()=>{expect(parseShopSearch({q:1234567890123})).toEqual({q:'1234567890123'});expect(parseShopSearch({q:'00012345'})).toEqual({q:'00012345'});expect(parseShopSearch({q:1e25})).toEqual({invalidFilter:true})})
 it('explicitly blocks malformed filters instead of showing unrelated products',()=>{
  expect(parseShopSearch({q:'x'.repeat(201)})).toEqual({invalidFilter:true})
  expect(parseShopSearch({cat:'bad'})).toEqual({invalidFilter:true})
  expect(parseShopSearch({q:['a','b']})).toEqual({invalidFilter:true})
 })
 it('caps page controls and makes unfiltered valid pages crawlable canonicals',()=>{
  expect(shopPageCount(100000000)).toBe(MAX_PUBLIC_CATALOG_PAGE)
  expect(shopPageSeo({page:2},100)).toEqual({canonical:'https://muslly.com/shop?page=2',noindex:false})
  expect(shopPageSeo({page:700},100)).toEqual({canonical:'https://muslly.com/shop',noindex:true})
  expect(shopPageSeo({q:'test'},100).noindex).toBe(true)
  expect(shopPageSeo({},undefined).noindex).toBe(false)
 })
 it('uses the same-filter count only for explicit invalid range',async()=>{
  const count=vi.fn(async()=>({error:null,count:100}))
  await expect(readPublicCatalogPage({data:null,error:{code:'PGRST103'},count:null},120,24,count)).resolves.toEqual({rows:[],total:100})
  expect(count).toHaveBeenCalledTimes(1)
 })
 it('does not claim zero if count is unavailable or inconsistent',async()=>{
  const count=vi.fn(async()=>({error:null,count:500}))
  await expect(readPublicCatalogPage({data:[],error:null,count:null},0,24,count)).resolves.toMatchObject({unavailable:true})
  expect(count).not.toHaveBeenCalled()
  await expect(readPublicCatalogPage({data:null,error:{code:'PGRST103'},count:null},120,24,count)).resolves.toMatchObject({unavailable:true})
  await expect(readPublicCatalogPage({data:null,error:{code:'42501'},count:null},120,24,count)).resolves.toMatchObject({unavailable:true})
  expect(count).toHaveBeenCalledTimes(1)
  await expect(readPublicCatalogPage({data:[1],error:null,count:100},0,24,count)).resolves.toMatchObject({unavailable:true})
 })
 it('distinguishes empty catalog from a valid short final page',async()=>{
  const count=vi.fn()
  await expect(readPublicCatalogPage({data:[],error:null,count:0},0,24,count)).resolves.toEqual({rows:[],total:0})
  await expect(readPublicCatalogPage({data:[1,2],error:null,count:26},24,24,count)).resolves.toEqual({rows:[1,2],total:26})
  expect(count).not.toHaveBeenCalled()
 })
})
