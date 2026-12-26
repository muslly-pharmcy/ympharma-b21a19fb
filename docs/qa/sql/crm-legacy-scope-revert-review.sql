-- Review-only inverse of the exact inspected baseline. No data changes.
DROP POLICY crm_legacy_destination_hold ON public.app_settings;
DROP POLICY crm_legacy_scope_hold ON public.crm_sync_log;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
 ON TABLE public.crm_sync_log TO anon, authenticated;
GRANT TRUNCATE ON TABLE public.app_settings TO anon, authenticated;
