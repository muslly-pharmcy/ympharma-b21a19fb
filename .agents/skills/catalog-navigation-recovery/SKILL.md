---
name: catalog-navigation-recovery
description: Verify public pharmacy catalogue navigation, Arabic search safety and exact tenant-safe pagination. Use when repairing storefront or search page range errors, broken deep links, or crawler navigation.
---
# Catalogue navigation recovery
1. Inspect the exact live HTTP response for ordinary pages, a malformed page, and a reasonable out-of-range page. Never generate arbitrary huge requests. Capture only public item IDs and response status; no actual orders or patient data.
2. Validate normalized search and explicitly override invalid raw keys before TanStack Router merges loader search. Preserve medicine names, dose/strength, and numeric barcodes; invalid filters show a recovery message rather than unrelated products.
3. For PostgREST 416 (PGRST103), use an exact count-only query with unchanged approved/public/search/category filters. Never infer zero from unknown count or substitute service-role access. If the count contradicts the range or is unavailable, fail closed.
4. Use accessible navigation links, self-canonical valid unfiltered pages, and a first-page recovery link. Verify desktop/mobile browser behavior, server-rendered HTML, and real isolated PostgREST. A unit mock or a build alone is not a browser or live-site result.
5. Preserve guest browsing, price inquiry, prescription warnings and all existing medical/product guardrails. Changes are source-review candidates until exact CI and deployment approval.
