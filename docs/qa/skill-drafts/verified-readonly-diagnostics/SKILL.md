---
name: verified-readonly-diagnostics
description: Find hidden write paths in health dashboards and separate safe status from isolated operational checks.
---
# Review draft
1. Trace actual UI mount handlers, server functions, storage and provider calls. GET, a label, or a "probe" is not proof of read-only behavior.
2. Inspect metadata-only actual grants, RLS and function definitions; never invoke a risky production probe to discover whether it succeeds. Use synthetic mocks and isolated database fixtures.
3. Prevent automatic orders/uploads/deletions, organization/role mutation, model dispatch and other side effects. Keep verified role and tenant checks; unknown remains untested, not green or an invented score.
4. Do not turn errors into guessed SQL or expose raw error/configuration data. Explicitly separate a status report from isolated full workflow acceptance.
5. Test false baseline, source/API bindings and manual UI behavior. For dangerous legacy privileges, prepare review-only exact revoke/rollback, test role denial and row preservation in isolated PostgreSQL, preserve real service until dependencies and authorized migration confirmed.
6. Require exact CI, independent review, isolated operational evidence and authorized deployment before claiming readiness or activating. The draft is not production permission.

7. Lock test coverage to reviewed suite source hashes, exact assertion count and sorted full-name digest. Reject missing/renamed cases even when counters balance. Copy only trusted Git-tree bytes to CI isolation, exclude credential files, verify attestation before running, distinguish local-only proof. A failed gate creates a review draft, never regenerates the expected inventory automatically or enables live operations.
