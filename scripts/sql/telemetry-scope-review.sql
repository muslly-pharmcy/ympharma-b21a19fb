-- REVIEW ONLY. Legacy telemetry has no organization or branch ownership.
-- Preserve rows and the trusted service role; restrict direct browser access.
BEGIN;
REVOKE ALL PRIVILEGES ON TABLE public.kernel_module_telemetry FROM PUBLIC, anon, authenticated;
CREATE POLICY kernel_module_telemetry_held_legacy_scope
  ON public.kernel_module_telemetry AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);
COMMIT;
