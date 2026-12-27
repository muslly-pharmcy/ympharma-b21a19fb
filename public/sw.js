// Public assets only. Never cache account HTML, API responses or patient data.
// Bump this version when changing the offline page or caching policy.
const OFFLINE_CACHE = 'muslly-offline-v5-ybhrmcdlgyccywpmiucz'
const ASSET_CACHE = 'muslly-assets-v5-ybhrmcdlgyccywpmiucz'
const OFFLINE_URL = '/offline.html'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(OFFLINE_CACHE).then((cache) => cache.add(OFFLINE_URL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((key) =>
      (key.startsWith('muslly-') || key.startsWith('workbox-') || key.startsWith('html-navigations') || ['api-cache', 'static-assets'].includes(key)) &&
      key !== OFFLINE_CACHE && key !== ASSET_CACHE,
    ).map((key) => caches.delete(key)))
    await self.clients.claim()
  })())
})

// Cache Storage does not enforce HTTP caching directives. Require an explicit
// public, immutable build response, and never store credentials or query URLs.
const ASSET_TYPES = {
  script: /^(?:application|text)\/(?:java|ecma)script$/,
  style: /^text\/css$/,
  image: /^image\/(?:png|webp|svg\+xml|x-icon|vnd.microsoft.icon)$/,
  font: /^(?:font\/woff2?|application\/(?:font-woff|font-woff2|x-font-woff))$/,
}

function cacheableAsset(request, response) {
  if (response.status !== 200 || response.type !== 'basic' || response.redirected || response.url !== request.url) return false
  const directives = (response.headers.get('cache-control') || '').toLowerCase().split(',').map((value) => value.trim())
  const maxAges = directives.filter((value) => /^max-age(?:\s*=|$)/.test(value))
  if (!directives.includes('public') || !directives.includes('immutable') ||
      maxAges.length !== 1 || !/^max-age=[1-9]\d*$/.test(maxAges[0]) ||
      directives.some((value) => /^(?:private|no-store|no-cache|must-revalidate|proxy-revalidate)(?:\s*=|$)/.test(value))) return false
  const vary = (response.headers.get('vary') || '').toLowerCase().split(',').map((value) => value.trim())
  if (vary.some((value) => value && value !== 'accept-encoding')) return false
  const mime = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
  return ASSET_TYPES[request.destination]?.test(mime) === true
}

function offlineFallback() {
  return new Response('الخدمة تحتاج اتصالًا بالإنترنت', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } })
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      try {
        const cache = await caches.open(OFFLINE_CACHE)
        return (await cache.match(OFFLINE_URL)) || offlineFallback()
      } catch {
        return offlineFallback()
      }
    }))
    return
  }
  if (url.search || request.headers.has('authorization') || request.headers.has('range') ||
      !['default', 'force-cache'].includes(request.cache)) return
  if (!ASSET_TYPES[request.destination] ||
      !/^\/assets\/[a-zA-Z0-9_.-]+[-.][a-zA-Z0-9_-]{8,}\.(js|css|woff2?|png|webp|svg|ico)$/.test(url.pathname)) return

  let writeCompletion = Promise.resolve()
  const result = (async () => {
    let cache
    try {
      cache = await caches.open(ASSET_CACHE)
      const cached = await cache.match(request)
      if (cached && cacheableAsset(request, cached)) return cached
    } catch {
      // Storage disabled, quota exceeded, or cache corrupted: network still works.
    }
    const response = await fetch(request)
    if (cache && cacheableAsset(request, response)) {
      const copy = response.clone()
      writeCompletion = (async () => {
        await cache.put(request, copy)
        const keys = await cache.keys()
        await Promise.all(keys.slice(0, Math.max(0, keys.length - 120)).map((key) => cache.delete(key)))
      })().catch(() => {})
    }
    return response
  })()
  event.respondWith(result)
  event.waitUntil(result.then(() => writeCompletion, () => undefined))
})
