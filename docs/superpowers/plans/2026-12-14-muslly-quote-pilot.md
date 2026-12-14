# Muslly quote pilot implementation plan and approved direction

**Goal:** improve discovery and delivery clarity now, and prove a private single-branch quote workflow before opening real intake.
**Design:** Keep existing TanStack storefront and protected checkout. Reuse existing public catalog authorization. Never pass a guest cart to the legacy medical request email/Sheets path. Reject Rx/unknown public items for quotes. Start with a read-only exact-barcode comparison of 30 configured products; use no live price until seller-price source, branch, freshness, and coverage are verified.

- [ ] Search: test normalized text/Arabic digits, unchanged numeric strengths, bounded disjunction and empty result vs temporary failure. Show a generic help CTA with no search text in link, and never suggest automatic substitutions.
- [ ] Delivery: centralize published districts and distinguish shop hours from order intake. Do not invent a second branch, fee or ETA.
- [ ] Quote: exercise approved/unknown Rx, exact identity, partial availability, totals, expiry, and stock unaffected. Only connect intake when private employee routing and data retention are confirmed.
- [ ] ERP: exercise confirmed price vs missing/stale/wrong branch or official reference only. Preserve fallback. Prepare no-PII pilot measurements (response duration, outcomes, mismatches), with no marketing trackers.
- [ ] Verify full suite and review candidate on existing host before release. Stop live intake if any privacy or branch gate is open.

**Owner update:** Public prices must not be shown. Replace the private quote-intake proposal with immediate visitor-initiated contact. Do not introduce a new request form, anonymous health-data intake, or ERP price exposure. Prioritize a women’s beauty and wellness page with source links and no weight-loss sales CTA, products, or guaranteed outcomes. Study ERP correspondence separately when actual stock evidence is available and keep it out of public pricing.
