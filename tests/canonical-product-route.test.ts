import { describe, expect, it } from 'vitest'
import { existsSync,readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
describe('Canonical public product route',()=>{
 it('has exactly the UUID catalogue path, not the conflicting legacy Shopify dynamic route',()=>{
  const tree=readFileSync('src/routeTree.gen.ts','utf8')
  expect(tree).toContain("path: '/product/$productId'")
  expect(tree).not.toContain('/product/$handle')
  expect(existsSync('src/routes/product.$handle.tsx')).toBe(false)
 })
 it('preserves the exact disabled legacy source outside compiled routes',()=>{
  const archive=readFileSync('docs/legacy/shopify-product-route.tsx.disabled')
  const gitBlob=Buffer.concat([Buffer.from('blob '+archive.length+'\0'),archive])
  expect(createHash('sha1').update(gitBlob).digest('hex')).toBe('0618eaaa71358bf1e873abb30ed2c6571a778000')
 })
})
