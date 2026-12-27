# Public prescription intake — fail-closed review

## Source and metadata observations
- The public Tools card routed to staff-only Vision Lab. The separate guest scanner accepted prescription/lab images; its RPC required login and could send raw images to an external provider, then use substring medicine matching for a shopping action.
- The guest prescription intake used service-role storage and database writes and then passed contact information and notes to a CRM integration. An actual authorized staff upload lifecycle was not proven.
- Approved backend configuration points to Supabase project `ybhrmcdlgyccywpmiucz`. Read-only catalog observations on 2026-12-27 (no patient rows queried): `store_prescription_uploads` has no tenant or branch column; permissive `rx_uploads_public_insert` permits anon/authenticated INSERT WITH CHECK true. Both roles have direct grants SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER. Staff SELECT and UPDATE use global admin/owner role checks. Storage policy `anyone upload prescription images` accepts PUBLIC inserts for the prescriptions bucket, although no bucket with id `prescriptions` was present in this project.
- Application changes prevent new guest file collection, provider calls, and legacy endpoint storage/CRM writes. They do not by themselves block direct Data API actions.
- The two SQL files in scripts/sql are review-only candidates. No production migration or data write executed. Before execution, verify RLS enabled, effective grants, inherited roles, any column-level grants and policy drift. Confirm all existing staff intake paths and isolation before promoting.

## Native isolated acceptance criteria
1. Anonymous role cannot insert, select, update, delete or truncate legacy receipt rows.
2. Non-staff authenticated users cannot insert a receipt or truncate/delete the table; staff SELECT/UPDATE remain unchanged.
3. Newly added permissive INSERT policies do not bypass the restrictive hold.
4. Anonymous and authenticated storage INSERT for prescriptions is denied even if another permissive storage policy exists. Storage actions on unrelated buckets are unaffected.
5. Revert restores the exact former policy/grant state in a disposable fixture; no production reversion to insecure policy without explicit authorization.
6. Before enabling public intake, implement tenant/branch-scoped, consented workflow and storage object ACL; verify real staff authorization on synthetic users and safe retention/cleanup. Do not use medicine-name similarity as sole purchase justification.

No live prescription, patient file, or model request was submitted.
