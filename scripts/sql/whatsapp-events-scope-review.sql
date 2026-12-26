-- REVIEW ONLY. No tenant/branch association on historical event rows.
-- Never assume this is safe to apply without protected staging/owner release.
BEGIN;
REVOKE ALL PRIVILEGES ON TABLE public.whatsapp_events FROM PUBLIC, anon, authenticated;
CREATE POLICY whatsapp_events_held_legacy_scope
  ON public.whatsapp_events AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);
COMMIT;
