import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
test('cart route is public; account checkout and cart API stay protected', () => {
  assert.ok(existsSync(new URL('../src/routes/cart.tsx', import.meta.url)))
  assert.match(read('src/routes/cart.tsx'), /createFileRoute\('\/cart'\)/)
  assert.match(
    read('src/routes/_authenticated/checkout.tsx'),
    /createFileRoute\('\/_authenticated\/checkout'\)/,
  )
  assert.match(
    read('src/lib/cart.functions.ts'),
    /middleware\(\[requireSupabaseAuth\]\)/,
  )
})
test('guest list does not transmit or persist personal data or prices', () => {
  assert.match(read('src/lib/guest-cart-store.ts'), /window\.sessionStorage/)
  assert.doesNotMatch(
    read('src/lib/guest-cart-store.ts'),
    /localStorage|checkout|fetch\(|supabase/,
  )
})
