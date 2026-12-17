# Single authoritative Supabase backend: preflight

Decision: the approved Supabase project is the single source of business data. The Lovable database is not a second writer for stock, orders, invoices or accounting. Keep the current connection and legacy queue state unchanged until a staged cutover is proven.

## Read-only baseline (2026-12-17, Yemen)

| Public schema | Approved Supabase | Lovable database |
| --- | ---: | ---: |
| Tables | 313 | 292 |
| Columns | 3516 | 3307 |
| RLS policies | 554 | 537 |
| Public-schema function signatures | 328 | 325 |

285 table names were common, 28 were only on the approved backend, and seven were only on Lovable. Identical names do not establish identical contracts. The counts and definitions, not row contents, were compared. The approved database includes accounting, sales and inventory tables not present in Lovable; do not copy them to Lovable.

The seven Lovable-only ERP tables (branch map, idempotency, inbound queue, item map, outbound queue, stock snapshots and sync conflicts) all returned exact counts of zero. No row payloads were read. The live read-only ERP pending route returned 503 / erp_sync_disabled. The v1 source depends on the outbound queue for pending orders and acknowledgments, on snapshots for reconciliation, and on idempotency routines before mutations. Empty tables do not prove that no client exists. The v1 switch must stay off.

The live change to the trust_pages read policy was verified in both backends. Lovable reported that its change was not captured by Drizzle; do not apply the Supabase migration draft to Lovable or record it as already migrated there. Reconcile its schema history separately if the provider requires it.

## Switch guard (all must pass before changing the live connection)

1. Separately check the browser's public database and the server's backend by project identity without logging credentials. Compare only route-required tables, constraints, RPC signatures and effective grants. Do not treat a source default or editor commit as proof of a deployed binding.
2. Categorize differences: required for live traffic, disabled legacy integration, or intentionally private to the approved backend. Do not replay all Drizzle or Supabase migrations against the other production database.
3. Rehearse any required migrations on fixtures in a disconnected clone, including anonymous storefront access, staff permissions, tenant isolation, stock reads, duplicate prevention and the authenticated agent. Keep the legacy v1 queues disabled and parked; do not enable them during rehearsal or cutover.
4. Prove one writer and preserve an exact rollback path. Verify backups and a restoration rehearsal, reconcile integration jobs without replaying them, and document the switch order. Do not make database, credential, DNS, billing, or traffic changes as part of this preflight.
5. Verify the live deployment and live agent separately from connector sync or preflight results.
