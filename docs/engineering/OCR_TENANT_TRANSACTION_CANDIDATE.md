# OCR tenant transaction candidate

**Not a production migration.** Outside supabase/migrations deliberately. PostgreSQL 17 CI applies the historical staging migration verbatim; related tables and permission functions are synthetic approximations. No live data or financial posting.

Explicit organization and import kind; quarantine legacy jobs without guessing; restrict caller reads and revoke browser writes; service-only invoker RPC checks membership, tenant, uploader, kind, status, exact decimals and completeness; one transaction for draft header and lines, job lock and unique source ID for retries. Strict candidate rejects all unmatched rows rather than skipping any. This changes a user-visible rule and needs review.

Remaining: integrate both invoice OCR and SBDMA handlers; protect all service-level staging writes and immutable provenance/lifecycle, verify actual database permission key and branch scope, bind idempotency to immutable source and current line state, test against full migrated schema and actual UI, reconcile old jobs and existing PO codes, generate migration and types using CLI, and independently review before rollout. Do not deploy this candidate directly.
