---
name: adaptive-ambient-rendering
description: Use when optional WebGL decoration, heavy animation, or a graphical background hurts low-bandwidth mobile use or fails in older browsers.
---
## Verification contract

Keep storefront content and static brand treatment available independently of the renderer. Do not hide navigation, product search, pharmacist handoff, or pricing inquiry based on capability.

1. Measure the actual built optional chunk (raw bytes and compressed bytes); record current branch and exact source.
2. Reproduce undesirable probes/downloads and unsupported browser APIs using controlled component tests before patching. Include narrow/reduced-motion, Save-Data, low CPU/memory, slow effective connection/downlink, visibility, old MediaQueryList API, and missing IntersectionObserver.
3. Keep heavy dynamic import behind a positive eligibility + visible viewport + window load + idle gate. Recheck before executing, subscribe to resource changes, cancel pending work on ineligibility and unmount. Never decode a clinical image or load a data source merely for decoration.
4. Free temporary WebGL context, isolate optional renderer errors, and leave static fallback accessible. Do not use GPU probes as a prerequisite for essential content.
5. Test source lifecycle and exact build. On a real Chromium fixture, emulate connection changes, assert zero slow-network requests/probes and visible brand/navigation, then upgrade network and observe an actual eligible probe; separately distinguish a real GPU render and native iPhone from a mocked capability probe.
6. Submit review-only with measured evidence; no deployment without independent release review. A green unit test alone does not certify real network/phone performance.

Current application: the original AmbientBackdrop had six reproducible failing lifecycle cases; 8 component cases and 7 existing SEO regression checks currently pass. Browser automation is added to the approved isolated suite; completion must be verified against actual CI. This is a project-scoped recipe, not a globally activated agent or permission grant.
