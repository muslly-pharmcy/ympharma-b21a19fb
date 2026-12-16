# OMEGA V500 — P0 checkpoint — 2026-12-16

Status: draft, not production approved. No production data was changed. No patient records were retrieved.

## Verified read-only baseline
- Supabase config matches MUSALLY PHARMA project; PostgreSQL 17, active.
- RLS enabled on all 50 public tables matching the scoped patient/prescription/AI/drug/product/medical/membership name filter. This is metadata, not an isolation test.
- Existing air_runs SELECT policy permits all active members of the organization. Server-side listRuns previously used the admin client with organization-only filtering.
- Public AIChat source in main is already a medication lookup rather than the older AI SUN public chat presentation; deployment parity is unverified.
- Catalog: 15,235 approved, of which 15,178 require prescription and 57 do not; 187 pending review require prescription. No rows returned for product_classifications. These flags are not proof of legal classification or pharmacist review.
- air_agents: 3 active rows (executive_assistant, inventory_analyst, pharmacy_assistant); ai_agents: 5 enabled, 2 disabled. Registries may overlap; activation does not prove runtime operation.
- Existing agent-skill-catalog.ts has 12 skill profiles; extend rather than duplicate.

## Changes in this branch
- Explicit ai.execute checks for all four AI server endpoints; actor and organization scoped run history. Administrative cross-user investigation needs a distinct permissioned/redacted route.
- Clinical gate rejects detected clinical requests before registered tools or model calls when grounding is absent, unverified or lacks a sourced warning. This is an interim fail-closed measure, not full clinical claim validation. Verified warnings are not proof of a dose or safety. Existing keyword routing has false negatives; public use requires a separate reviewed-leaflet-only path.
- Static regression checks; CI and E2E still required.

## RLS follow-up (proposal, not applied)
Review all clients and policies in an isolated migrated database. Proposed tightening for the existing named policy:
```sql
alter policy air_runs_read_org on public.air_runs
using (
  actor_user_id = (select auth.uid())
  and organization_id in (
    select organization_id from public.organization_members
    where user_id = (select auth.uid()) and status = 'active'
  )
);
```
Generate a migration through the project CLI after dependency review; do not run on production yet. Test anonymous, non-member, two distinct members of same org, cross-org, disabled membership, staff permission boundaries, and separate admin auditing. Use synthetic data only. Review other AI memory tables, prescription files/blobs, storage and SECURITY DEFINER RPCs. No isolated database branch was available; no paid resource created.

## Remaining release gates
- P0: role E2E, RLS synthetic fixtures, clinical source identity and output verification, local Rx/OTC pharmacist review (unknown stays restricted).
- P1: broken product links; approved matching images; exact product leaflet; search, stock, prices; cart, prescription and request E2E.
- P2: reconcile agent registries with real executions, skill coverage, central clinical evidence, independent review, budget tests.
- P3: existing design system, RTL/mobile, product, women's care and patient portal.
- P4: Playwright, measured CWV, SEO, restoration drill, independent review. No merge or deployment until gates pass.
