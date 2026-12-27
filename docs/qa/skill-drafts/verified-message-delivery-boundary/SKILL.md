---
name: verified-message-delivery-boundary
description: Use when WhatsApp, SMS, or a customer notification provider accepts user-supplied destinations, forwards order details, or returns uncertain message receipts.
---
# Verified message delivery boundary (review draft)

1. Trace every emitter from a committed source record to provider request. Establish tenant/branch, contact ownership, purpose-specific consent, and destination verification. A checkout field, role alone, or global setting is not consent. Missing evidence: hold external delivery, preserve the source transaction and staff review.
2. For manual test traffic, require an existing authorized actor and exact configured recipient, use a fixed non-personal payload or verified template. Normalize once to canonical E.164 with the country prefix; serialize digits only at the transport boundary. Never drop the prefix and then reinterpret the value as a national number.
3. Require explicit validated server sender configuration; no fallback identity. Constrain endpoint, disallow redirects, and suppress raw provider error bodies. Treat timeouts, unexpected redirects, and invalid/missing/conflicting receipts as unknown; never auto-retry uncertain POSTs. Distinguish provider acceptance from actual delivery.
4. Before activation design a durable, tenant-scoped outbox with unique idempotency key, atomic claim, verified callback signatures, reconciliation, and minimized payload. Actual authenticated role, external destination, consent, template/API and hosted tests must all pass. No real messages or credentials in test fixtures.
5. Test old source with malformed destination, wrong country prefix, redirect, missing configuration, raw upstream data, ambiguous receipt, and hold continuity. Re-run exact tests after changes. Report the limits of mock, loopback, staging and production evidence separately.

This draft derives from repeatable source/transport tests; independent skill-behavior evaluation remains required.
