-- REVIEW ONLY — NOT AN AUTOMATIC MIGRATION. Execute only against an isolated fixture
-- first, and re-check the exact live schema/grants before any production approval.
-- Current authenticated staff SELECT and UPDATE policies intentionally unchanged.
BEGIN;

REVOKE SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.store_prescription_uploads FROM anon;
REVOKE INSERT, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.store_prescription_uploads FROM authenticated;

-- Preserve the legacy permissive policy for rollback but prevent it, or any
-- newly added permissive policy, from granting direct guest inserts.
CREATE POLICY prescription_intake_hold_insert
  ON public.store_prescription_uploads AS RESTRICTIVE FOR INSERT
  TO anon, authenticated WITH CHECK (false);

-- Scope only to the prescription bucket; do not change unrelated storage
-- paths or approved staff SELECT/UPDATE/DELETE.
CREATE POLICY prescription_intake_storage_hold_insert
  ON storage.objects AS RESTRICTIVE FOR INSERT
  TO anon, authenticated WITH CHECK (bucket_id <> 'prescriptions');

COMMIT;
