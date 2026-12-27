---
name: gateway-credential-boundary
description: Verify that AI provider transports cannot forward credentials or payloads through redirects. Use when modifying shared server-side SDK fetch adapters.
---

# Gateway credential boundary

1. Pin the exact source and SDK version. Identify custom credential headers, request bodies, and redirect settings; do not print or obtain real keys.
2. Reproduce with two disposable loopback origins, a synthetic key and valid synthetic provider response. Test 301, 302, 303, 307 and 308 via the installed SDK; assert no receiver gets the custom credential, request result rejects, and initial call count matches the test's retry configuration.
3. Enforce the smallest shared transport control; in Fetch set redirect:error after caller options. Preserve successful 200 behavior, request/run ID and documented provider contract. Never follow redirects just to make a provider health check pass.
4. Run focused tests, typecheck, lint and full exact CI. Keep real provider smoke separately authorized and synthetic. Record red and green output, exact commit, skip counts, and the independent review result separately.
5. Do not infer that a simulated redirect proves a historical breach, that one adapter covers all providers, or that passing tests authorize production deployment, clinical data access, budget changes, or credentials.
