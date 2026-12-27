# Account and supplier ledger candidates

## Scope and reproducibility
Both generators reuse the trial balance validation CTE and use exact PostgreSQL numeric arithmetic. The supplier generator additionally uses the organization's payables account mapping and validates supplier attribution and cost-center branch ownership. They generate read-only SQL, not production APIs or migrations.

- Account report: `node scripts/sql/ympharma-account-ledger-candidate.mjs > /tmp/account-ledger.sql` (psql variables: org_id, currency, from_date, to_date, account_id).
- Supplier report: `node scripts/sql/ympharma-supplier-ledger-candidate.mjs > /tmp/supplier-ledger.sql` (psql variables: org_id, currency, from_date, to_date, supplier_id).
- Synthetic tests: run the corresponding `ympharma-account-ledger-fixtures.mjs` and `ympharma-supplier-ledger-fixtures.mjs` generators, then execute their SQL in authorized isolated PostgreSQL with ON_ERROR_STOP. Require 15 and 14 result rows respectively, all passed=true.

## Observed evidence
On 2026-12-27 the account and supplier candidate CTEs each reconciled opening + movement = closing in a read-only aggregate check against the available sample. All 15 account and 14 supplier synthetic cases passed (29 new cases; 48 cumulative with the preceding 19 trial-balance cases). Tests compare running balance sequences and fail-closed statuses, including no data, other organizations, malformed supplier tags, mismatched branches and invalid journal amounts. No actual amounts, party identities or patient data are recorded here. No production writes.

## Safety and completeness
The output is provisional; the shared gate supports unit exchange rate with zero rounding adjustment only. Same-day movements use journal UUID as a deterministic tie-breaker, not proven chronological posting order. Supplier balance is credit minus debit. Do not equate that net balance with aged invoice-level outstanding debt. Aging requires authoritative due dates and payment allocations. Customer statements require a verified customer subledger mapping and attribution contract; do not infer them from unrelated sales totals.

The candidate requires a finance-authorized scoped connection, independent completeness checks and authenticated RLS behavior tests. A user-supplied organization ID is a filter, not authorization. Partial visibility must not be interpreted as a complete ledger. Validate reversal, fiscal carry-forward, multi-currency, audit ordering, reconciliation with supplier control totals, high-volume pagination, UI/export authorization and tests before release. No changes to production, posting, deployment, or merge are authorized by this audit.

## Next implementation dependency
Confirm customer receivables attribution and invoice/payment allocation model, then implement customer statements and aging without creating parallel ledger tables. Prioritize a verified invoice-document linkage, cash/bank reconciliation, and reporting UI only after access and source contracts are settled.
