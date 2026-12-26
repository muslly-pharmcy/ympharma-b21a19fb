---
name: offline-cache-boundary
description: Validate service-worker asset caching and online/offline continuity before publishing a pharmacy app or moving its hosting.
---
Inspect the exact worker shipped by the build and the origin's real response headers. Cache Storage does not enforce HTTP directives. Never cache navigation, API, authorization, range or query-bearing assets. Require flat content-hash build paths, exact response URL, 200 basic non-redirected responses, compatible MIME, explicit public immutable positive age and no private/no-store/no-cache or user-varying response. If storage is denied, use network and a safe offline message, not a false success.

Run the actual worker source in the isolated event harness: `bunx vitest run tests/pwa-cache-boundary.test.ts`. Then run Chromium tests in `e2e/connection-repair.e2e.ts`, including a loopback origin with synthetic asset headers and disconnected navigation. Inspect real CacheStorage keys. Require both desktop and mobile runs, record iPhone hardware separately. Use only synthetic content; no patient information. Confirm exact host headers before deployment, and retire old app caches only as part of a versioned update. Do not advertise offline order confirmation or clinical advice. 
