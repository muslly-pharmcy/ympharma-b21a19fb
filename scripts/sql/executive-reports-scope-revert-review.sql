-- REVIEW ONLY. Restore the inspected legacy grants (and associated risk).
BEGIN;
DROP POLICY executive_reports_held_legacy_scope ON public.executive_reports;
GRANT ALL PRIVILEGES ON TABLE public.executive_reports TO anon, authenticated;
COMMIT;
