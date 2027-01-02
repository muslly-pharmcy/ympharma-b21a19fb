import { describe,expect,it } from 'vitest'
import { readFileSync } from 'node:fs'
import { loadStorefrontCatalog } from '@/lib/storefront-catalog-loader'
describe('Storefront loader data boundary',()=>{
 it('page depends on its data props, not its route module',()=>{
  const page=readFileSync('src/pages/Storefront.tsx','utf8')
  const route=readFileSync('src/routes/index.tsx','utf8')
  expect(page).not.toContain("from '@/routes/index'")
  expect(route).toContain('<Storefront initial={Route.useLoaderData()}')
 })
 it('preserves actual products and category loader data',async()=>{
  const products={items:['synthetic'],total:1,page:1,pageSize:8}
  const categories=[{id:'synthetic-category'}]
  expect(await loadStorefrontCatalog(async()=>products,async()=>categories,{unavailableProducts:{unavailable:true}})).toEqual({products,categories})
 })
 it('category and product failures are represented separately',async()=>{
  const fallback={items:[],total:0,page:1,pageSize:8,unavailable:true}
  const categories=[{id:'synthetic-category'}]
  expect(await loadStorefrontCatalog(async()=>{throw Error('synthetic')},async()=>categories,{unavailableProducts:fallback})).toEqual({products:fallback,categories})
  const products={items:['synthetic'],total:1,page:1,pageSize:8}
  expect(await loadStorefrontCatalog(async()=>products,async()=>{throw Error('synthetic')},{unavailableProducts:fallback})).toEqual({products,categories:undefined})
 })
})
