# Trial balance candidate — evidence and scope

This work adds a read-only, organization- and currency-scoped SQL report candidate; it is not a production API, a new financial ledger, a database migration, or a certified accounting statement.

## Reproduction

- Generate synthetic fixtures: `node scripts/sql/ympharma-trial-balance-candidate-fixtures.mjs > /tmp/ympharma-report-fixtures.sql`
- In an approved isolated PostgreSQL environment, run `psql -X -v ON_ERROR_STOP=1 -f /tmp/ympharma-report-fixtures.sql` using an independently configured scoped connection. Require all 19 result rows and all `passed` fields true.
- The report query itself accepts psql variables `org_id`, `currency`, `from_date`, `to_date`. Run only as a finance-authorized scoped read role; never treat operator-supplied tenant identifiers as authorization or expose the script through an unrestricted privileged endpoint.

## Evidence, 2026-12-27

- Executed the report CTE using a read-only aggregate validation; the available sample was provisional and balanced for opening, period movements and closing. No transaction values or identifiers are included here.
- Executed all 19 synthetic scenarios as SQL, with 19 expected results and amount assertions passing. These are isolated CTE fixtures, not a live multi-user/RLS behavioral test.
- Verified exact numeric amount handling down to four decimal places, prior-period opening, posted-only cutoff, and fail-closed handling of missing data, invalid journal lines, currency mismatches, unsupported FX/rounding, missing accounts and orphan/cross-organization references.

## Mandatory remaining gates

- Identify the canonical financial source and supported currency conversion/rounding contract; never merge legacy and ERP ledgers by summing both.
- Verify fiscal-period opening/closing and reversal semantics, document-to-ledger reconciliation, zero-movement account requirements, historical account changes, branch/cost-center scope, and full accounting fixtures.
- Validate actual authenticated role isolation and completeness of the read scope in staging; partial visibility must never be treated as a complete organization trial balance.
- Require statement review by a qualified accountant, independent code review, UI/export authorization and audit, pagination/load tests, build/test CI and rollback before any release.

## Report catalog requirements

Use a registry with report identity, source and grain, permissions, period and currency, formula, reconciliation and export evidence. Prioritize journal and general ledger, trial balance, supplier/customer statements and aging, opening and closing balances, financial statements, cash/bank, sales/purchases/returns, free goods/compensation, batches/expiry/stock movements, stock count differences, document sequence and unposted documents, insurance and invoices/vouchers. Reuse verified implementations; do not copy proprietary report templates or real transaction data.
