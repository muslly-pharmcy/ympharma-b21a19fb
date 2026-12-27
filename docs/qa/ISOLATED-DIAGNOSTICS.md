# Phoenix / Titanos isolated diagnostics — Skill Creator candidate (not promoted)

Phoenix is evidence classification, not live operations. Titanos executes only
the fixed test allowlist through the Linux network-isolated runner. The caller
cannot supply command strings, tests, service keys or production targets.

Run `node --test scripts/qa/isolated-diagnostics-checks.mjs`, then
`node scripts/qa/isolated-diagnostics.mjs` from the exact trusted checkout with
dependencies already installed. No real environment file is allowed. GitHub Actions materializes only verified tracked Git tree bytes in a temporary workspace; dotenv and local credential configuration names are excluded without reading their content. The container verifies the commit, tree-bound file list, file SHA-256 and Git blob hashes against the workflow-attested manifest and digest. This is checkout evidence, not a cryptographic reviewer signature. Then it uses a network-disabled, capability-dropped Docker container; the runner verifies that loopback is the only interface. A network
namespace probe failure, missing/duplicate suite, skipped/unknown assertion,
counter mismatch, missing case name hash/count, modified suite source, source attestation mismatch or failed process holds the result. The inventory is pinned to explicit reviewed tests; never automatically regenerate it merely to convert a failing test into success. Local partial checkouts report verified_in_isolation_local, never CI-certified. Test logs remain temporary;
only sanitized counts, suite hashes and fixed reason codes are retained.

A report is not certification of every function or a clinical/financial
transaction. Repeated regression tests are not new distinct transactions.
A failure yields a repair skill draft with allowlisted suite IDs. Reproduce the
failure, review the actual source, create a minimal patch, add a reproducer,
rerun the checks, and obtain independent review. No automatic production writes,
privilege grants, provider calls, enrollment, migrations or deployment.
The draft does not install a runtime skill or authorize autonomous changes.

Stale-client cache invalidation, actual browser response headers, same-user
scope changes, protected hosting, and rollback must still be rehearsed before
deployment. A displayed authorization snapshot expires within 30 seconds or
on focus/visibility change; it is not an instantaneous revocation event.

Rapid refresh must acquire a synchronous in-flight guard before starting the read, not rely on asynchronous React loading state. Invalidate the guard on focus/visibility/expiry and fence the late response. Tested duplicate calls red (two reads) then green (one read), plus expired response and strict phase-shape cases.
