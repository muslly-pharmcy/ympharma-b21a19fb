---
name: verified-scoped-analytics
description: Verify real analytics against authoritative source fields, tenant/branch scope, complete counts, accounting meaning and explicit unknown states.
---
# Review draft
- Inspect metadata only: authoritative organization and branch attribution, relationships, statuses and timestamps; never read private source records just to diagnose a dashboard.
- Validate active actor membership and branch ownership, or complete organization branch IDs. Rows without branch attribution cannot be shown to branch-restricted actors.
- Prove exact counts, not a capped result array. Use stable date boundaries and label what is actually being measured; distinguish created records from dispensing time, batches from stock available, rows from revenue. Unknown, failed query or incomplete aggregate is null, never zero.
- Use synthetic foreign/corrupt/expired/draft and >row-limit fixtures; validate actual native/PostgREST filters and UI/re-auth handling. Do not export without independently checked export permission and scope.
- No automatic real writes or production diagnostics; keep a staged source candidate, exact CI, independent review and performance/staging gates before publication.

- Coalesce rapid refresh calls with a synchronous in-flight guard before React state commits; release only for the current generation or explicit invalidation. Test a rapid same-tick duplicate (old hook started two reads), async responses after expiry, and changed scope. Test actual authenticated/unauthenticated HTTP no-store behavior in protected staging before deployment.
