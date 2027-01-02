\set ON_ERROR_STOP on
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA storage;
GRANT USAGE ON SCHEMA storage TO anon, authenticated;
CREATE TABLE public.store_prescription_uploads (id integer PRIMARY KEY, status text NOT NULL);
INSERT INTO public.store_prescription_uploads VALUES (1, 'synthetic');
ALTER TABLE public.store_prescription_uploads ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.store_prescription_uploads TO anon, authenticated;
CREATE POLICY rx_uploads_public_insert ON public.store_prescription_uploads
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY rx_uploads_admin_select ON public.store_prescription_uploads
  FOR SELECT TO authenticated USING (current_setting('test.staff', true) = 'yes');
CREATE POLICY rx_uploads_admin_update ON public.store_prescription_uploads
  FOR UPDATE TO authenticated USING (current_setting('test.staff', true) = 'yes')
  WITH CHECK (current_setting('test.staff', true) = 'yes');

CREATE TABLE storage.objects (id int PRIMARY KEY, bucket_id text NOT NULL);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon, authenticated;
CREATE POLICY "anyone upload prescription images" ON storage.objects
  FOR INSERT TO PUBLIC WITH CHECK (bucket_id = 'prescriptions');
CREATE POLICY synthetic_other_bucket_insert ON storage.objects
  FOR INSERT TO PUBLIC WITH CHECK (bucket_id = 'unrelated');

SET ROLE anon;
INSERT INTO public.store_prescription_uploads VALUES (2, 'baseline');
INSERT INTO storage.objects VALUES (1, 'prescriptions');
RESET ROLE;
DO $$ BEGIN
  IF NOT has_table_privilege('anon', 'public.store_prescription_uploads', 'TRUNCATE')
     OR NOT has_table_privilege('authenticated', 'public.store_prescription_uploads', 'TRUNCATE')
  THEN RAISE EXCEPTION 'baseline grants not reproduced'; END IF;
END $$;
\ir public-prescription-intake-hold-review.sql

-- Verify actual role privileges plus existing staff access and storage scope.
SET ROLE anon;
DO $$ BEGIN
  BEGIN INSERT INTO public.store_prescription_uploads VALUES (3, 'denied');
    RAISE EXCEPTION 'anonymous insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM public.store_prescription_uploads;
    RAISE EXCEPTION 'anonymous select unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.store_prescription_uploads SET status = 'denied';
    RAISE EXCEPTION 'anonymous update unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM public.store_prescription_uploads;
    RAISE EXCEPTION 'anonymous delete unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN TRUNCATE public.store_prescription_uploads;
    RAISE EXCEPTION 'anonymous truncate unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO storage.objects VALUES (2, 'prescriptions');
    RAISE EXCEPTION 'anonymous prescription storage unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  INSERT INTO storage.objects VALUES (3, 'unrelated');
END $$;
RESET ROLE;

SET ROLE authenticated;
SET test.staff = 'no';
DO $$ BEGIN
  BEGIN INSERT INTO public.store_prescription_uploads VALUES (4, 'denied');
    RAISE EXCEPTION 'authenticated insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM public.store_prescription_uploads;
    RAISE EXCEPTION 'authenticated delete unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN TRUNCATE public.store_prescription_uploads;
    RAISE EXCEPTION 'authenticated truncate unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  IF (SELECT count(*) FROM public.store_prescription_uploads) <> 0
  THEN RAISE EXCEPTION 'non-staff read unexpectedly succeeded'; END IF;
  BEGIN INSERT INTO storage.objects VALUES (4, 'prescriptions');
    RAISE EXCEPTION 'authenticated prescription storage unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  INSERT INTO storage.objects VALUES (5, 'unrelated');
END $$;
SET test.staff = 'yes';
DO $$ BEGIN
  IF (SELECT count(*) FROM public.store_prescription_uploads) <> 2
  THEN RAISE EXCEPTION 'staff read changed'; END IF;
  UPDATE public.store_prescription_uploads SET status='staff-updated' WHERE id=1;
  IF (SELECT status FROM public.store_prescription_uploads WHERE id=1) <> 'staff-updated'
  THEN RAISE EXCEPTION 'staff update failed'; END IF;
END $$;
RESET ROLE;

-- Simulate permission drift: regrant the direct table privilege, verify
-- the restrictive policy continues to prevent insertion.
GRANT INSERT ON public.store_prescription_uploads TO anon, authenticated;
SET ROLE anon;
DO $$ BEGIN
  BEGIN INSERT INTO public.store_prescription_uploads VALUES (6, 'denied');
    RAISE EXCEPTION 'anonymous drift bypass succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET ROLE authenticated;
DO $$ BEGIN
  BEGIN INSERT INTO public.store_prescription_uploads VALUES (7, 'denied');
    RAISE EXCEPTION 'authenticated drift bypass succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
REVOKE INSERT ON public.store_prescription_uploads FROM anon, authenticated;

-- Rehearse the rollback ONLY in the disposable fixture.
\ir public-prescription-intake-hold-revert-review.sql
SET ROLE anon;
INSERT INTO public.store_prescription_uploads VALUES (8, 'restored');
INSERT INTO storage.objects VALUES (6, 'prescriptions');
RESET ROLE;
SET ROLE authenticated;
INSERT INTO public.store_prescription_uploads VALUES (9, 'restored');
INSERT INTO storage.objects VALUES (7, 'prescriptions');
RESET ROLE;

DO $$ DECLARE privilege text; BEGIN
  FOREACH privilege IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']
  LOOP
    IF NOT has_table_privilege('anon', 'public.store_prescription_uploads', privilege)
       OR NOT has_table_privilege('authenticated', 'public.store_prescription_uploads', privilege)
    THEN RAISE EXCEPTION 'rollback failed restoring %', privilege; END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE policyname IN
      ('prescription_intake_hold_insert','prescription_intake_storage_hold_insert'))
  THEN RAISE EXCEPTION 'rollback left restrictive policies'; END IF;
END $$;
SELECT 'PASS: direct grants, role checks, storage scope, drift guard and rollback' AS result;
