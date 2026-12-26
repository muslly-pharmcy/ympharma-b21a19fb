---
name: auth-recovery-rehearsal
description: Qualify password recovery when changing a pharmacy application authentication route, SMTP sender, Auth hook, deployment host, or backend; reject false confidence from form-only tests.
---

# Auth recovery rehearsal

Use before declaring a hosting migration independent or a password-reset repair complete. The public production auth contract is separate from a local synthetic fixture. Never send password-reset messages to a real customer, change a real account, reveal a token, or alter provider redirect/hook settings solely to pass QA.

1. Pin application source, selected backend, redirect origin, supported auth flow (implicit or PKCE), sender, hook signature owner and worker/consumer. Read only authorized metadata; if the dashboard is inaccessible, record the unknown fields rather than assuming configuration.
2. Inspect the callback client and route: the SDK can clear callback fragments before React mounts. A fragment or a stored session alone is not evidence of recovery. Gate the form and submit operation on an SDK-validated recovery event with the matching callback session and user; reject expired, missing or changed context, invalidate on use/sign-out.
3. Qualify the new path in isolated Auth + SMTP capture (no network to customers). Seed one synthetic existing account with a synthetic branch role, prove old login, request reset, verify exactly one captured email/recipient, verify link's Auth endpoint and exact authorized callback origin, follow it, require a verified recovery session after fragment clearing, change the synthetic password through the gated UI, reauthenticate and confirm the same user/role and old password denial. Check for duplicate mail. Do not record passwords, tokens, reset links, email bodies or sensitive headers in logs/artifacts.
4. Capture exact commit/test environment, whether actual SMTP capture and browser were used, and distinguish provider-independent built-in Auth email test from a particular production custom email-hook/consumer. A local sink success does not demonstrate deliverability to external inboxes or hosted staging. If a custom hook is active, separately prove signature, queue receipt, consumer idempotency, delivery receipt, callback and recovery.
5. Before cutover, require a protected nonproduction environment with actual chosen sender and redirect allowlist, one controlled test recipient and only synthetic user/account, a validated same-branch user login after reset, invalid replay denial, and rollback. Preserve guest storefront and production service, no arbitrary role grant or DNS change.

Run the source regression tests and the Isolated password recovery delivery GitHub Actions workflow. Treat skipped, interrupted or failed checks as unqualified, not successful. Require independent review before merge. Preserve the existing production hook until the selected replacement is separately authorized and proven.
