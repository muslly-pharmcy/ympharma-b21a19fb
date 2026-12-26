---
name: evidence-gated-repair
description: Use when repairing ERP, medication, AI-agent, integration, accounting or deployment failures with incomplete test artifacts, inconsistent counts, concurrency races, stale report contracts, or a need to qualify a release safely.
---

# Evidence-gated repair

A successful repair is a reproducible transition from a real defect to verified behavior. A nonempty file, green CI badge, visual demo, or version name is not sufficient evidence of an operational fix.

## Workflow

1. Pin the exact source commit, relevant schema version, environment, affected operation, and expected business invariant. Identify the authorized target. Keep production and synthetic QA separate. Do not carry clinical records, secrets, credentials, real stock or financial records into fixtures.
2. Reproduce the precise broken behavior with a negative test or actual failing gate. Record the failure with source and scope. Distinguish unavailable storage from a valid empty result, a rejected write from a confirmed mutation, and an interrupted artifact from a complete result.
3. Fix the narrow root cause in a separate branch. If behavior depends on privileges, authorization is scoped to an active organization/branch/role and the exact resource. Revalidate source identity and returned write receipts. Do not make new permissions, provider charges, live migrations, or production changes merely to pass a test.
4. Re-run the failure as a regression test, then affected integration and compatibility tests. Use independent native database concurrency tests for races; if a limit is reserved, never charge the same request twice, and never turn unknown provider usage into zero. Verify the denied paths cause no unauthorized effects.
5. Preserve actual raw proof and hash the exact source. For sharded operations, count distinct primary operation IDs, not seed records, retries, duplicate receipts or supplemental reads. Repeated SQL report calls are counted separately from distinct source documents. A parse failure or missing shard is unqualified. Resume only the missing work.
6. Recheck the specific release contract. If a historical regex rejects a newer module, inspect the actual import, verify its documented replacement, preserve the prior functional contract and add only that known module to the allowed versions. Never silence or weaken a real failure to get a green build.
7. Request independent review when the release involves security, money, healthcare or cross-tenant data. Record open items. Package the exact tested commit, preserve rollback/evidence, and follow the owner's scope for save-only versus release. A candidate, merged source, saved version and deployed service are distinct states.
8. A deployment claim requires actual provider deployment for the exact build and relevant endpoint/behavior verification. Do not change production routing, domain, authorization, or data until applicable gates and authorization hold.

## Quick operating checks

| Symptom | Required action |
| --- | --- |
| JSON proof exists but is truncated | Validate strict JSON; preserve incomplete file; rerun only that shard |
| Load test repeats an ID | Separate invocations from distinct operations and distinct source documents |
| Model budget storage returns error/unknown | Fail closed; no permissive empty-result substitution |
| Counter modification loses a race | Re-read exact row, bounded CAS or transactional reservation; deny replaced identity |
| Staff-specific medical info unavailable | Do not present no allergies/conditions as verified; do not produce unsupported clinical guidance |
| Old test fails on versioned filename | Verify exact replacement and invariant; update narrow assertion only |
| GitHub checks green but preview inaccessible | Source/build qualified, runtime or deployment remains unverified |
| Saved version lacks deployment ID | Saved only; do not imply current live site changed |

## Scripts and verification

Run python -m unittest -v test_evidence_gate from scripts/. Helpers reject malformed/duplicate JSON, mismatched source and repeated operation IDs, and saved-versus-deployed confusion. They are read-only primitives; project-specific tests must independently validate source facts, ledger and stock reconciliation, real SQL executions, authorization and data integrity. Do not treat fabricated projections as evidence.

Actual baseline failures that informed this pattern: an interrupted nonempty proof was skipped by an existence-only resume loop; an outdated import-version assertion rejected the already verified successor; budget lookup ignored a database error. Tests demonstrate strict proof rejection and exact release-claim distinction; the skill has not been pressure-tested across arbitrary agents.

## Required result record

- Exact source and environment (synthetic/staging/production).
- Reproduced defect and test before/after.
- Counts by category, independent checks and evidence hashes.
- What changed and what remains unverified.
- Save/publish status, rollback plan and next missing step.
