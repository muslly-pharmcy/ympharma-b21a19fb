# MUSLLY | Storefront and care program — phase 1

No bulk catalog edit, no prescription-flag removal, no job suspension, no DNS edit, no data synchronization, and no production release in this branch.

## Verified baseline (2026-12-17 Yemen)

- Approved public records: 15,234, of which 12,963 have no category. 15,177 are marked prescription-required and 57 are marked false. This is an existing flag, not a product classification determination.
- None of those rows had a non-empty image_url in the approved Supabase table. This measures one column only; separate approved media storage was not counted. Illustration is not a product photo.
- Approved Supabase: 20 job definitions, 20 active, 0 failed in the last 6 hours in the visible pg_cron history. Lovable connection: 48 registered and active, 0 failed in that history window. Active does not prove recent execution. The screenshot's counts and historic errors are not current verified evidence. Do not pause all jobs; compare each owner's dependencies and recent successful runs first.
- Public root: HTTP 200; www: HTTP 421 on the fresh probe. Verify DNS ownership and the hosting project's current secure www setup/canonical redirect target before any edit. No apex change while it works.
- P1 code: public care entry and prescription guidance without photo upload; confirm delivery details with the team instead of guaranteeing minutes, availability, courier or refrigeration. Keep relationship between shipped build and editor version separate.

## First catalogue review batch

catalog-classification-pilot-20261217.csv contains 42 approved public, currently uncategorized candidates selected using unambiguous-looking personal-care name phrases only. Negative screen for obvious medicine wording/strength markers; not proof of an OTC or non-medical regulatory decision. Staff must verify the label, manufacturer, pack and category, then approve each row individually. No prescription flags, stock or prices change. Prioritize up to 50 product-only, matching, approved photos by actual demand once a reliable demand source is available; do not claim these 42 are top sellers. Retain clearly labeled category imagery in the meantime.

## Further phases and gates

| Capability | First testable milestone | What is still gated |
| --- | --- | --- |
| Search and product safety | Review actual names and dyslexic/Arabic-digit variants; exact pack match and source | No broad unreviewed drug substitutions, classification changes, or new dosing claims |
| Prescription and Arabic voice | Staff-reviewed transcript from mock recordings/documents, an explicit checkbox to share and editable redaction | No patient media in unapproved storage, messaging, logs, or vendors. No voice diagnosis, recommended medicine or generated child doses |
| Doctor-pharmacy portal | One mock clinic and pharmacy; identity, scoped authorization, consent and access audit gates | No onboarding of real clinics, invitations, automatic acquisition or dispensing |
| Family vault | Synthetic role matrix for individual profiles, authorized delegation, revocation and protected allergies | No shared automatic health access and no real patient imports |
| Cold chain & tracking | Simulate sensors and stale/missing/out-of-range signals, human review and minimized tracking | No cold-chain guarantee, location collection or precise ETA without validated operations and consent |
| Chronic/refill and scarcity | Synthetic opt-in, unsubscribe, reconciliation, one notification draft after an authoritative confirmed event | No auto-refill, live sending, availability guarantees or dynamic pricing. Keep price on inquiry |
| ERP & operations | Approved read-only actual inventory source, per branch, pilot with one pack; establish source time and rollback | No IIS print-stock source, dual writer, live reorder, mass cron changes or cutover |
| Publishing | Independent scanner, unit/browser/smoke tests; verify exact build served at domain | No bypass, no deployment approval inferred from this document |

Skill Creator creates a reviewed, testable draft per recurring issue. It does not edit production, receive raw sensitive logs or enable actions. Go/no-go by exact release commit and evidence, not screenshot status.
