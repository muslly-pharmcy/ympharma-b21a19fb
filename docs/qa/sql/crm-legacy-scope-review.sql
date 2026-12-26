-- REVIEW ONLY. Do not apply to a live database until native/REST review,
-- authorized staff workflow and rollback verification are completed.
-- Legacy CRM logs have no tenant/branch owner column.
REVOKE ALL PRIVILEGES ON TABLE public.crm_sync_log FROM PUBLIC, anon, authenticated;
CREATE POLICY crm_legacy_scope_hold ON public.crm_sync_log
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
-- TRUNCATE bypasses row policies across all settings, including protected keys.
REVOKE TRUNCATE ON TABLE public.app_settings FROM PUBLIC, anon, authenticated;
-- Keep every non-CRM setting under its existing policy. Global sheet targets
-- are not scoped and may contain private webhook tokens.
CREATE POLICY crm_legacy_destination_hold ON public.app_settings
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (key NOT IN ('google_sheets_spreadsheet_id', 'google_sheets_range', 'google_sheets_webhook_url'))
  WITH CHECK (key NOT IN ('google_sheets_spreadsheet_id', 'google_sheets_range', 'google_sheets_webhook_url'));
