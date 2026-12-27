---
name: verified-inbound-webhook-receipts
description: Use when inbound provider callbacks appear to succeed despite missing secrets, uncertain persistence, cross-account payloads, or unscoped stored messages.
---
# Verified inbound webhook receipts (review draft)
Follow the exact route aliases to a single server-only handler. Read database metadata, not customer records, to establish whether the storage table can bind provider account and sender to an authorized tenant/branch. A signed webhook is authentication of payload origin, not authorization to insert into an unscoped tenant table.
1. Test missing secret/config, raw bytes (including UTF-8 edge cases), malformed signatures, invalid signed payloads, mixed account batches, wrong sender, oversized body, persistence error, duplicate replay, and valid authorized acknowledgement using synthetic provider requests only.
2. Bound byte length while streaming; verify strict signature on original bytes before parsing. Validate every entry and its sender scope. Rate limit using verified or bounded keys; never log a full payload or raw provider/DB error.
3. Return a successful delivery acknowledgement only for a real committed, tenant-scoped durable receipt or independently verified exact duplicate. Unknown persistence must not be counted as duplicate. If storage lacks required scope, hold and clearly distinguish retryable failure from success; do not silently drop or replay messages.
4. Inspect RLS, direct grants (including TRUNCATE/MAINTAIN), restrictive policy interaction, and service boundary. Prepare reversible migrations outside the auto-apply route until independently tested. Preserve data and verify actual baseline/candidate/revert with isolated native tests.
5. Re-run exact CI and protected staging, and verify true provider receipts before reporting operational. Distinguish handshake, signature, durable storage, downstream handling, and delivery as separate gates.

This draft is derived from source and synthetic native tests. Separate agent skill-behavior evaluation remains outstanding.
