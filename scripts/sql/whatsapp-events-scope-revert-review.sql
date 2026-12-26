-- REVIEW ONLY, inverse of the inspected baseline. Restores the legacy risk.
BEGIN;
DROP POLICY whatsapp_events_held_legacy_scope ON public.whatsapp_events;
GRANT ALL PRIVILEGES ON TABLE public.whatsapp_events TO anon, authenticated;
COMMIT;
