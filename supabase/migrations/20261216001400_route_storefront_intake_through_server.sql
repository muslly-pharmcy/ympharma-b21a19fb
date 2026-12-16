BEGIN;

-- Guests still use the validated server handlers; remove only direct table INSERT.
DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1 FROM (VALUES ('store_prescription_uploads', 'rx_uploads_public_insert'), ('store_refill_subscriptions', 'refills_public_insert'), ('ai_widget_events', 'widget_events_public_insert'), ('store_bundle_orders', 'bundle_orders_public_insert')) AS e(t, policy)
    LEFT JOIN pg_class c ON c.oid = to_regclass('public.' || e.t)
    WHERE c.oid IS NULL OR NOT c.relrowsecurity
      OR NOT has_table_privilege('service_role',c.oid,'INSERT')
      OR EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid AND p.polname=e.policy
        AND (p.polcmd <> 'a' OR NOT p.polpermissive OR pg_get_expr(p.polwithcheck,p.polrelid) IS DISTINCT FROM 'true'))
  ) THEN
    RAISE EXCEPTION 'Unexpected storefront intake contract; no changes made';
  END IF;
END;
$preflight$;

DROP POLICY IF EXISTS rx_uploads_public_insert ON public.store_prescription_uploads;
REVOKE INSERT ON TABLE public.store_prescription_uploads FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS refills_public_insert ON public.store_refill_subscriptions;
REVOKE INSERT ON TABLE public.store_refill_subscriptions FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS widget_events_public_insert ON public.ai_widget_events;
REVOKE INSERT ON TABLE public.ai_widget_events FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS bundle_orders_public_insert ON public.store_bundle_orders;
REVOKE INSERT ON TABLE public.store_bundle_orders FROM PUBLIC, anon, authenticated;

DO $verify$
BEGIN
  IF EXISTS (
    SELECT 1 FROM (VALUES ('store_prescription_uploads', 'rx_uploads_public_insert'), ('store_refill_subscriptions', 'refills_public_insert'), ('ai_widget_events', 'widget_events_public_insert'), ('store_bundle_orders', 'bundle_orders_public_insert')) AS e(t, policy)
    JOIN pg_class c ON c.oid=to_regclass('public.' || e.t)
    WHERE has_any_column_privilege('anon',c.oid,'INSERT')
      OR has_any_column_privilege('authenticated',c.oid,'INSERT')
      OR NOT has_table_privilege('service_role',c.oid,'INSERT')
  ) THEN
    RAISE EXCEPTION 'Storefront intake ACL verification failed; rolling back';
  END IF;
END;
$verify$;

COMMIT;
