-- REVIEW ONLY. Restore the inspected legacy grants (and associated risk).
BEGIN;
DROP POLICY kernel_module_telemetry_held_legacy_scope ON public.kernel_module_telemetry;
GRANT ALL PRIVILEGES ON TABLE public.kernel_module_telemetry TO anon, authenticated;
COMMIT;
