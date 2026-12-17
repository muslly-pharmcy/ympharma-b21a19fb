---
name: muslly-site-health-repair
description: Use when the owner asks to fix what the periodic site check found on muslly.com, or says "أصلح أعطال فحص الموقع", "فحص الموقع", "الصيانة الدورية", "site health", "the 12-hour check failed". Reads the latest check run, repairs each failing check with a regression test, and writes a new repair skill for any failure type that has no playbook yet.
---

# Muslly site-health repair

The site checks itself every 12 hours and only records results. Nothing repairs code unattended: repairs happen in a conversation, through this skill.

## Workflow

1. Read the newest run. Rows live in `health_checks` of the approved site database (the one in `config/public-backend.ts`, not the Lovable-managed one) where `details->>kind = 'site-health'`. Read-only, through the selected admin client. `details.checks` holds one entry per check: `id`, `status`, `detail`.
   **Success:** you can list every check whose status is `fail` or `warn`.
2. If the newest run is older than 13 hours, the schedule itself is the fault: check that the schedule `site-health-12h` exists and that the published site answers `POST /api/public/hooks/site-health` (a 404 means the route is not published yet).
3. Reproduce each failure against `https://muslly.com` and against the preview before changing anything. A check that fails live but passes in preview is a publishing gap, not a code fault: report it and ask the owner to publish; do not edit code.
4. For each real fault, look for a playbook: a skill in `.agents/skills/` named `repair-<check id with ":" and "/" replaced by "-">`, then the table below. Follow it.
5. No playbook? Repair it, then capture the repair as a new skill (next section).
6. Add or update one regression test per repaired rule, run the focused tests and the build check, verify in the preview, then re-run the check from `/control-tower/site-health` («افحص الآن») or wait for the next run.
   **Success:** the repaired check id is `pass` in a run newer than the fix.

## Known check families

| Check id | Usual cause | Where to look |
| --- | --- | --- |
| `page:<path>` | Route crashed on the server, or was renamed | Server logs for that path; `src/routes`; `src/lib/public-sections.ts` must list only pages that exist |
| `store:inquiry-button` | Card stopped rendering the inquiry action, or the live site is behind the preview | `src/components/store/ProductInquiryLink.tsx`, `src/routes/shop.tsx` |
| `store:whatsapp-number` | A link built outside the shared builder | `src/lib/guest-inquiry.ts` is the only builder |
| `store:no-login`, `store:no-prices` | A guest surface regained a login step or a price | Guest storefront rules in project memory |
| `protected:<path>` | Staff content rendered before the access check | The route's guard and its server functions; treat as a security fault and use `pharma-security-audit-gates` |
| `asset:<path>` | File missing from the published output | `public/`, the sitemap route |
| `data:catalog` | Site database unreachable or public read rule changed | `/api/public/health`; do not widen access to make it pass |
| `data:unsorted-products` | Products without a section — a content task, not a fault | Needs the owner's product grouping source |

## Capturing a new repair skill

When a failure type had no playbook and you fixed it, write `.agents/skills/repair-<check-id>/SKILL.md` before closing the turn, following the `skill-creator` skill (`principles.md`, workflow shape). Keep it to: the symptom as the check reports it, how to confirm the cause, the fix that worked and why, the regression test that guards it, and what must not be changed to make the check pass. Then apply the draft so it is available next time, and add its row to the table above only if it is a whole new family.

Write a skill only for a cause that can recur. A one-off (an expired domain, a single bad row) goes in the reply to the owner instead.

## Boundaries

- Never loosen a check, a guard or an access rule so a run turns green; a failing check is evidence.
- No database schema or business-row changes, no price or prescription-flag changes, and no publishing as part of a repair unless the owner asked for it in that conversation.
- The check target is fixed to the live site in `src/lib/site-health/run.server.ts`; do not make it caller-supplied.
