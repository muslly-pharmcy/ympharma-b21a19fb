# Catalog bridge: preflight only

Approved Supabase is the storefront's source of truth. Lovable's internal database is a separate system, not a standby. This directory provides read-only reconciliation, not a deployment or a runtime bridge.

1. Save an authorized, read-only snapshot from each database using `fingerprints.sql`; use a repeatable snapshot if paging. Keep the exports private and delete them after the comparison. Never commit them.
2. Run `node --test ops/catalog-bridge/compare.test.mjs`. Pass parsed snapshot arrays to `compareCatalog(approved, lovable)`; it returns counts only. A shared code plus three matching fields is not proof of identical products, batches, units or permissions.
3. Review mirror-only records and unkeyed/ambiguous records before any write. No deletion, overwrite, implicit category remapping or UUID copying. Confirm units, identity and dependencies independently.
4. Stage an allowlisted one-way catalog projection in isolation. Existing rows retain their authority; check write ownership, no added public stock or prices, replay no-op, interruption recovery, readback and rollback before live use. Keep schema migrations separate from row synchronization.
5. Do not synchronize users, roles, secrets, sessions, patients, insurance, prescriptions, orders, financial records, inventory balances or either ERP's job outbox with this pipeline. Each requires its own access and migration contract.

No database credentials, actual exports, migrations, scheduler or writes are included.
