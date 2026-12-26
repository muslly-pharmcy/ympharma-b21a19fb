---
name: verified-telemetry-boundary
description: Audit AI monitoring and management dashboards for scoped ownership, safe metadata, exact collection and verified persistence receipts before production rollout.
---
# Verified telemetry boundary (review draft)
1. Enumerate all reader/writer call sites and actual target table metadata: grants, RLS, FK scope, raw columns. Never query private payload rows for this task.
2. Reproduce unauthorized aggregation, ignored DB errors, incomplete capped reads, unknown-as-zero and raw text serialization with synthetic cases.
3. Hold unprovable legacy readers with an explicit unknown/held disposition. Keep role verification and underlying service operation behavior. A visible dashboard is not authorization.
4. Use fixed label allowlists, bounded finite numbers and distinguish unknown usage. Never persist arbitrary error/model/user data or credentials. No unknown or partial receipt is success; no automatic retry.
5. Prepare review-only ACL and inverse, test baseline/revocation/regrant/authorized receipt/row preservation in isolated PostgreSQL. Do not apply to live data without exact approved target and review.
6. Require tenant/branch binding, privacy/retention, completeness, source semantics, exact CI, independent review and protected staging for reactivation. This draft does not authorize production changes.
