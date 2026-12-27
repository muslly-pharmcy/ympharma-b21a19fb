---
name: crm-export-transport-verification
description: Verify safe CRM export transport with synthetic data, exact spreadsheet text and destination contracts; use before changing integrations or external delivery retries.
---
1. Pin exact source; map data, credentials, destination configuration and retry callers. Do not read or transmit live contact or clinical records during tests.
2. Reproduce HTTP redirects with two isolated loopback origins and synthetic keys and contact values. Assert no credential or payload reaches redirected origin. Preserve legitimate direct success.
3. For Google Sheets text, use RAW and encode path parameters, validate identifiers, preserve leading zeros and formula-looking text. Never include upstream response bodies or exception details in logs or operator status.
4. Treat uncertain delivery as needing reconciliation, not proof of failure or successful delivery. Validate durable log receipts, scoped config, consent, destination ownership and idempotency before enabling any real exports. Never allow automatic fallback to unrelated destinations or infer consent from connection presence.
5. Record source/fixture hashes, RED/GREEN, lint/typecheck and exact CI. Independent review and protected staging are separate from production activation.
