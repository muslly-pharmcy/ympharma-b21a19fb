---
name: verified-executive-report-boundary
description: Review or implement management reports, scheduled summaries, and exports whose source scope, totals, and destination must be verified before use.
---

# Verified executive reporting
1. Inventory actual schemas, scope columns, actor role checks, grants/row policies and every direct caller. Never read sensitive production rows for boundary QA.
2. Define per-metric time range, source, type, completeness, currency and scope. Explicitly distinguish missing/error/held from true zero. Never calculate revenue from unconfirmed order total alone.
3. Require server-derived organization and permitted branches. If historical rows lack ownership or the recipient is not a verified administrative destination, refuse to assemble/export/send. Do not expose customer, patient or query-string data.
4. Capture authorized report snapshots independently of delivery. Use durable idempotency and explicit receipts for queued vs delivered vs unknown. Never label a null receipt as success, never guess or retry ambiguous delivery.
5. Test baseline and candidate with isolated two-tenant fixtures, malformed role/result and destination, actual branch denial, row-limit and decimal correctness, cron/auth denial, failure/retry and data-preserving rollback. Test the real UI held/error/empty states.
6. Record exact source hashes and independent check output; report review, staging, and live verification separately. No role/DB migration or real recipient delivery without the applicable release approval.
