import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { loadStorefrontCatalog } from '../src/lib/storefront-catalog-loader'

afterEach(() => vi.useRealTimers())

describe('home route catalog isolation', () => {
  const options = { timeoutMs: 50, unavailableProducts: { unavailable: true } }
  it('preserves products and categories when available', async () => {
    await expect(loadStorefrontCatalog(async () => ({ items: ['A'] }), async () => ['B'], options))
      .resolves.toEqual({ products: { items: ['A'] }, categories: ['B'] })
  })
  it('keeps categories when products reject and never exposes backend errors', async () => {
    await expect(loadStorefrontCatalog(async () => { throw new Error('internal details') }, async () => ['B'], options))
      .resolves.toEqual({ products: { unavailable: true }, categories: ['B'] })
  })
  it('keeps products when categories reject', async () => {
    await expect(loadStorefrontCatalog(async () => ({ items: ['A'] }), async () => { throw new Error('offline') }, options))
      .resolves.toEqual({ products: { items: ['A'] }, categories: undefined })
  })
  it('finishes within a fixed limit even if the catalog never responds', async () => {
    vi.useFakeTimers()
    const result = loadStorefrontCatalog(() => new Promise<never>(() => {}), async () => ['B'], options)
    await vi.advanceTimersByTimeAsync(50)
    await expect(result).resolves.toEqual({ products: { unavailable: true }, categories: ['B'] })
    expect(vi.getTimerCount()).toBe(0)
  })
  it('uses the resilient loader on home and keeps a direct contact link in its outage view', () => {
    expect(readFileSync('src/routes/index.tsx', 'utf8')).toContain('loadStorefrontCatalog(')
    const home = readFileSync('src/pages/Storefront.tsx', 'utf8')
    expect(home.split('تعذّر تحميل المنتجات الآن.')[1]?.split(') : products.length')[0])
      .toContain('href={PHARMACY.whatsappUrl}')
  })
})
