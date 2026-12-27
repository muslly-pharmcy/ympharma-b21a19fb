---
name: responses-transport-verification
description: Verify Responses API completion, metering, cancellation, and explicit provider routing without sending customer or patient data. Use for repairs to the canonical server Responses transport.
---
# Responses transport verification
1. Pin exact source and record the failing fixture before editing. Mock fetch or use loopback only and synthetic credentials; never transmit pharmacy data, payment details, or patient information.
2. Test terminal completed, failed, incomplete, malformed and truncated streams, split UTF-8 and CRLF, cancellation, missing/invalid usage and provider routing. A 200 response alone is not proof of completion. An uncertain accepted request must not be automatically replayed or sent to a second provider.
3. Require explicit server configuration when rehearsing provider independence. Test locked direct-only and gateway-only policies; reject incompatible caller preference. Never change live secrets or backend selection through this skill.
4. Run exact CI in addition to focused tests. Separate mocked transport, actual protected staging, and live readiness; document each gate. Budget reservation/settlement, clinical consent, model validation, and provider contract approval are separate mandatory gates.
