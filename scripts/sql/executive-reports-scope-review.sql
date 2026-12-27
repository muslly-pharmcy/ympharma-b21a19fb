-- REVIEW ONLY. Historical reports carry no organization or branch identifier.
-- Preserve rows and the trusted service role; restrict direct browser access.
BEGIN;
REVOKE ALL PRIVILEGES ON TABLE public.executive_reports FROM PUBLIC, anon, authenticated;
CREATE POLICY executive_reports_held_legacy_scope
  ON public.executive_reports AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);
COMMIT;
