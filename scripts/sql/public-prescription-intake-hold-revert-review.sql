-- REVIEW ONLY — restores the observed Dec 27 grant/policy configuration, which
-- is unsafe for public intake. Do not apply to production without explicit
-- approval and a replacement protected workflow. Compare grants before use.
BEGIN;

DROP POLICY prescription_intake_storage_hold_insert ON storage.objects;
DROP POLICY prescription_intake_hold_insert ON public.store_prescription_uploads;

GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.store_prescription_uploads TO anon;
GRANT INSERT, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.store_prescription_uploads TO authenticated;

COMMIT;
