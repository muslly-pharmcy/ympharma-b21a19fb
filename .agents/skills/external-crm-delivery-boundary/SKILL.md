---
name: external-crm-delivery-boundary
description: Use when a customer-data export may use global settings, an unverified destination, legacy retries, or an ambiguous delivery receipt.
---
# External CRM delivery boundary (draft; agent-level evaluation pending)
1. Trace the intake record, service scope, export queue, transport and retry. Pin exact source and schema; never read live customer or health records for the test.
2. Treat event-provided consent, a spreadsheet ID, a service secret and a pending status as insufficient proof. Require fresh server-derived actor/scope, approved destination and purpose-specific consent. Minimize payload. Without authoritative evidence, return an explicit hold before any secondary copy, configuration fallback, scan or transfer; keep the source record intact.
3. Reproduce failures with synthetic mocks and isolated native fixtures. Test missing/failed config and receipts, forged consent, cross-scope attempts, concurrent claims, ambiguous transport completion, retry after revocation. Verify zero outbound for held cases; verify local intake still works.
4. Reopening requires proved destination ownership, durable scoped operation ID, atomic claim, identity-bound provider result, explicit ambiguous status and manual reconciliation. Never silently retry a potentially committed append; never activate from a client flag or old pending row.
5. Separate source-level, mocked, native DB, real transport and protected staging evidence. Document hold to staff; retain historical source records without copying or deleting. Independent review before deployment.
