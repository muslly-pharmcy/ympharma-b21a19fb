import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

const source = readFileSync('public/sw.js', 'utf8')
const origin = 'https://fixture.invalid'
const asset = origin + '/assets/chunk-AbCd1234.js'
const headers = { 'content-type': 'application/javascript', 'cache-control': 'public, max-age=31536000, immutable' }
function response(overrides: Record<string, string> = {}, redirected = false) {
  const r = new Response('synthetic', { headers: { ...headers, ...overrides } })
  Object.defineProperties(r, { type: { value: 'basic' }, redirected: { value: redirected }, url: { value: asset } })
  return r
}
function request(url = asset, options: Record<string, unknown> = {}) {
  return { method: 'GET', mode: 'cors', destination: 'script', url, headers: new Headers(), cache: 'default', ...options }
}
type HarnessEvent = { request?: ReturnType<typeof request>; respondWith?: (response: Promise<Response>) => void; waitUntil: (work: Promise<unknown>) => void }
function harness() {
  const handlers = new Map<string, (event: HarnessEvent) => void>()
  const cache = { match: vi.fn(async (_request: unknown): Promise<Response | undefined> => undefined), put: vi.fn(async () => {}), keys: vi.fn(async () => []), delete: vi.fn(async () => true), add: vi.fn(async () => {}) }
  const caches = { open: vi.fn(async () => cache), match: vi.fn(async () => undefined), keys: vi.fn(async () => ['muslly-assets-v4-ybhrmcdlgyccywpmiucz', 'muslly-offline-v4-ybhrmcdlgyccywpmiucz']), delete: vi.fn(async () => true) }
  const fetch = vi.fn(async (_r: unknown) => response())
  runInNewContext(source, { self: { location: { origin }, addEventListener: (name: string, fn: (event: HarnessEvent) => void) => handlers.set(name, fn), clients: { claim: async () => {} }, skipWaiting: async () => {} }, URL, Response, caches, fetch })
  async function dispatch(r: ReturnType<typeof request>) {
    let provided: Promise<Response> | undefined
    const pending: Promise<unknown>[] = []
    handlers.get('fetch')!({ request: r, respondWith: (p: Promise<Response>) => { provided = p }, waitUntil: (p: Promise<unknown>) => { pending.push(p) } })
    const result = provided ? await provided : undefined
    await Promise.all(pending)
    return result
  }
  return { handlers, cache, caches, fetch, dispatch }
}

describe('actual worker cache boundary', () => {
  it.each([
    ['query string', request(asset + '?opaque=synthetic')],
    ['authorization', request(asset, { headers: new Headers({ authorization: 'Bearer synthetic-test' }) })],
    ['range', request(asset, { headers: new Headers({ range: 'bytes=0-8' }) })],
    ['explicit no-store', request(asset, { cache: 'no-store' })],
    ['nested path', request(origin + '/assets/private/chunk-AbCd1234.js')],
  ])('does not intercept %s', async (_case, r) => {
    const h = harness()
    expect(await h.dispatch(r)).toBeUndefined()
    expect(h.caches.open).not.toHaveBeenCalled()
  })
  it.each([
    ['private', { 'cache-control': 'private, max-age=3600' }, false],
    ['no-store even with immutable', { 'cache-control': 'public, immutable, no-store' }, false],
    ['not explicitly public', { 'cache-control': 'max-age=3600, immutable' }, false],
    ['private with quoted directive', { 'cache-control': 'public, immutable, max-age=3600, private = "cookie"' }, false],
    ['conflicting age', { 'cache-control': 'public, immutable, max-age=0, max-age=3600' }, false],
    ['no-cache', { 'cache-control': 'public, immutable, no-cache' }, false],
    ['HTML fallback', { 'content-type': 'text/html' }, false],
    ['user-dependent vary', { vary: 'Cookie' }, false],
    ['redirect', {}, true],
  ] as const)('returns network %s without persisting it', async (_case, headers, redirected) => {
    const h = harness(); h.fetch.mockResolvedValueOnce(response(headers, redirected))
    expect(await (await h.dispatch(request()))!.text()).toBe('synthetic')
    expect(h.cache.put).not.toHaveBeenCalled()
  })
  it('caches only explicitly public immutable build JS and uses the verified cache hit', async () => {
    const h = harness()
    const first = await h.dispatch(request())
    expect(first?.status).toBe(200)
    expect(h.cache.put).toHaveBeenCalledTimes(1)
    h.cache.match.mockResolvedValueOnce(response())
    expect((await h.dispatch(request()))?.status).toBe(200)
    expect(h.fetch).toHaveBeenCalledTimes(1)
  })
  it('does not serve a previously stored private or malformed response', async () => {
    const h = harness(); h.cache.match.mockResolvedValueOnce(response({ 'cache-control': 'private, no-store' }))
    expect((await h.dispatch(request()))?.status).toBe(200)
    expect(h.fetch).toHaveBeenCalledTimes(1)
    expect(h.cache.put).toHaveBeenCalledTimes(1)
  })
  it('keeps network available if CacheStorage throws', async () => {
    const h = harness(); h.caches.open.mockRejectedValueOnce(new Error('quota denied'))
    expect((await h.dispatch(request()))?.status).toBe(200)
    expect(h.fetch).toHaveBeenCalledTimes(1)
  })
  it('offline fallback remains available even if cache storage is unavailable', async () => {
    const h = harness(); h.fetch.mockRejectedValueOnce(new Error('offline')); h.caches.open.mockRejectedValueOnce(new Error('quota denied')); h.caches.match.mockRejectedValueOnce(new Error('quota denied'))
    const offline = await h.dispatch(request(origin + '/account', { mode: 'navigate', destination: 'document' }))
    expect(offline?.status).toBe(503)
    expect(await offline?.text()).toContain('الإنترنت')
    expect(h.cache.put).not.toHaveBeenCalled()
  })
  it('never persists a navigation even on successful network', async () => {
    const h = harness()
    expect((await h.dispatch(request(origin + '/account', { mode: 'navigate', destination: 'document' })))?.status).toBe(200)
    expect(h.cache.put).not.toHaveBeenCalled()
  })
  it('purges v4 caches upon activation', async () => {
    const h = harness(); const pending: Promise<unknown>[] = []
    h.handlers.get('activate')!({ waitUntil: (p: Promise<unknown>) => pending.push(p) })
    await Promise.all(pending)
    expect(h.caches.delete).toHaveBeenCalledTimes(2)
  })
})
