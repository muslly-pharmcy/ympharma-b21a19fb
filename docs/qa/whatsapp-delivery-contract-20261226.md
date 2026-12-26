# WhatsApp delivery boundary — review only

The legacy checkout passed phone/name/address/payment/total to an automatic sender with a global master switch; that did not establish destination ownership or consent. The candidate preserves checkout RPC/response and removes that side effect. Legacy callers receive an explicit held result, never read global settings or dispatch. The admin screen shows a mandatory hold independently of the previous setting. Existing exact administrator checks, server recipient allowlist, fixed test text and template allowlist remain.

The old recipient resolver returned international digits without a plus; Yemen-first normalization could reinterpret that as national input and prepend 967 again. The resolver now returns canonical E.164 and preserves rejection of ambiguous local/partial numbers. Existing explicitly configured Yemen international numbers are still accepted. The old sender silently fell back to a hardcoded business ID, followed redirects and returned provider error strings. Candidate explicitly validates configured sender ID/token, rejects redirect, sanitizes errors, distinguishes known rejection from uncertain outcome, and only accepts a single non-conflicting well-formed known-format message ID. Unrecognized receipts are held for reconciliation. No claim that a valid request was actually delivered.

Meta's official Cloud API overview and message response documentation:
- https://developers.facebook.com/documentation/business-messaging/whatsapp/overview
- https://developers.facebook.com/docs/whatsapp/guides/interactive-messages

The tests use mock and real loopback HTTP only; no actual Meta request, token, customer records, or send. Required before any automatic activation: tenant/branch and customer contact ownership verification; documented purpose-specific consent; verified provider account and approved template; durable outbox/idempotent atomic dispatch/receipts, cryptographically authenticated webhooks, and reconciliation. Confirm current provider API version/format in a protected staging environment; no version upgrade assumed. This candidate does not authorize deployment.
