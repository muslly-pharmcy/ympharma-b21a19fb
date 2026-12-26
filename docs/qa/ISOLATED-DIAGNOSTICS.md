# Phoenix / Titanos isolated diagnostics — Skill Creator candidate (not promoted)

Phoenix is evidence classification, not live operations. Titanos executes only
the fixed test allowlist through the Linux network-isolated runner. The caller
cannot supply command strings, tests, service keys or production targets.

Run `node --test scripts/qa/isolated-diagnostics-checks.mjs`, then
`node scripts/qa/isolated-diagnostics.mjs` from the exact trusted checkout with
dependencies already installed. No real environment file is allowed. GitHub Actions copies source into a temporary dotenv-free workspace, then uses a network-disabled, capability-dropped Docker container; the runner verifies that loopback is the only interface. A network
namespace probe failure, missing/duplicate suite, skipped/unknown assertion,
counter mismatch or failed process holds the result. Test logs remain temporary;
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
